import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes, createHash } from 'crypto';
import { PrismaService } from './prisma.service';
import {
  CreateUserDto,
  CreateUserSiteDto,
  UpdateSelfUserDto,
  UpdateUserDto,
  UpdateUserPasswordDto,
  UpdateUserSiteDto,
  UpsertUserSettingsDto,
} from './dto';
import { AuditService } from './audit.service';
import { AuthUser } from './types';

const SYSTEM_ROLE_NAMES = ['SUPER_ADMIN', 'ADMIN'] as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: { search?: string; status?: string }) {
    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(query.search
          ? {
              OR: [
                { email: { contains: query.search, mode: 'insensitive' } },
                { name: { contains: query.search, mode: 'insensitive' } },
                { username: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(query.status ? { status: query.status as never } : {}),
      },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        profileSettings: true,
        sites: {
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        _count: {
          select: {
            videos: true,
            apiKeys: true,
            auditLogs: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((user) => this.serializeUser(user));
  }

  async getCurrent(id: string) {
    return this.findOne(id);
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 20 },
        apiKeys: { orderBy: { createdAt: 'desc' } },
        profileSettings: true,
        sites: {
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        _count: {
          select: {
            videos: true,
            apiKeys: true,
            auditLogs: true,
          },
        },
      },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    return this.serializeUser(user);
  }

  async getRoles(actor?: AuthUser) {
    const roles = await this.prisma.role.findMany({
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: {
            users: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: SYSTEM_ROLE_NAMES.includes(role.name as (typeof SYSTEM_ROLE_NAMES)[number]),
      editable: actor ? this.canEditRolePermissions(actor, role.name) : true,
      immutableReason: actor && !this.canEditRolePermissions(actor, role.name) ? this.getRoleImmutableReason(actor, role.name) : null,
      assignedUsersCount: role._count.users,
      permissions: role.permissions.map((entry) => ({
        id: entry.permission.id,
        key: entry.permission.key,
        description: entry.permission.description,
      })),
    }));
  }

  async getPermissions() {
    const permissions = await this.prisma.permission.findMany({
      orderBy: { key: 'asc' },
    });

    return permissions.map((permission) => ({
      id: permission.id,
      key: permission.key,
      description: permission.description,
    }));
  }

  async create(actor: AuthUser, dto: CreateUserDto) {
    this.assertRoleAssignmentAllowed(actor, dto.roles?.length ? dto.roles : ['USER']);
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: dto.email }, ...(dto.username ? [{ username: dto.username }] : [])],
      },
    });

    if (existing) {
      throw new BadRequestException('Пользователь с таким email или логином уже существует.');
    }

    const roleRecords = await this.prisma.role.findMany({
      where: { name: { in: dto.roles?.length ? dto.roles : ['USER'] } },
    });

    if (!roleRecords.length) {
      throw new BadRequestException('Не удалось назначить роли пользователю.');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        username: dto.username?.trim() || null,
        name: dto.name,
        passwordHash,
        canUpload: dto.canUpload ?? true,
        storageLimitMb: dto.storageLimitMb ?? 20480,
        bandwidthLimitMb: dto.bandwidthLimitMb ?? 102400,
        status: (dto.status ?? 'ACTIVE') as never,
        roles: {
          create: roleRecords.map((role) => ({
            roleId: role.id,
          })),
        },
        profileSettings: {
          create: {},
        },
      },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        profileSettings: true,
        sites: true,
        _count: {
          select: {
            videos: true,
            apiKeys: true,
            auditLogs: true,
          },
        },
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.create',
      entityType: 'User',
      entityId: user.id,
      metadata: {
        email: user.email,
        username: user.username,
        roles: roleRecords.map((role) => role.name),
      },
    });

    return this.serializeUser(user);
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto) {
    await this.ensureUserExists(id);

    const user = await this.prisma.user.update({
      where: { id },
      data: {
        username: dto.username === undefined ? undefined : dto.username?.trim() || null,
        name: dto.name,
        canUpload: dto.canUpload,
        storageLimitMb: dto.storageLimitMb,
        bandwidthLimitMb: dto.bandwidthLimitMb,
        status: dto.status as never,
      },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        profileSettings: true,
        sites: true,
        _count: {
          select: {
            videos: true,
            apiKeys: true,
            auditLogs: true,
          },
        },
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.update',
      entityType: 'User',
      entityId: id,
      metadata: dto,
    });
    return this.serializeUser(user);
  }

  async updateSelf(actor: AuthUser, dto: UpdateSelfUserDto) {
    await this.ensureUserExists(actor.id);

    const normalizedUsername = dto.username === undefined ? undefined : dto.username?.trim() || null;
    if (normalizedUsername) {
      const existing = await this.prisma.user.findFirst({
        where: {
          username: normalizedUsername,
          id: { not: actor.id },
          deletedAt: null,
        },
      });

      if (existing) {
        throw new BadRequestException('Пользователь с таким логином уже существует.');
      }
    }

    const user = await this.prisma.user.update({
      where: { id: actor.id },
      data: {
        username: normalizedUsername,
        name: dto.name,
      },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        profileSettings: true,
        sites: true,
        _count: {
          select: {
            videos: true,
            apiKeys: true,
            auditLogs: true,
          },
        },
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.self.update',
      entityType: 'User',
      entityId: actor.id,
      metadata: dto,
    });

    return this.serializeUser(user);
  }

  async updateRoles(actor: AuthUser, id: string, roles: string[]) {
    await this.ensureUserExists(id);
    this.assertRoleAssignmentAllowed(actor, roles);
    const roleRecords = await this.prisma.role.findMany({ where: { name: { in: roles } } });
    if (!roleRecords.length) {
      throw new BadRequestException('Не удалось сохранить роли пользователя.');
    }
    await this.prisma.userRole.deleteMany({ where: { userId: id } });
    await this.prisma.userRole.createMany({
      data: roleRecords.map((role) => ({ userId: id, roleId: role.id })),
    });
    await this.auditService.log({
      actor,
      action: 'users.roles',
      entityType: 'User',
      entityId: id,
      metadata: { roles },
    });
    return this.findOne(id);
  }

  async updateRolePermissions(actor: AuthUser, roleId: string, permissions: string[]) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    if (!this.canEditRolePermissions(actor, role.name)) {
      throw new BadRequestException(this.getRoleImmutableReason(actor, role.name));
    }

    if (permissions.includes('*') && !actor.roles.includes('SUPER_ADMIN')) {
      throw new BadRequestException('Только super admin может назначать wildcard permission "*".');
    }

    const permissionRecords = await this.prisma.permission.findMany({
      where: { key: { in: permissions } },
    });

    const requested = new Set(permissions);
    const found = new Set(permissionRecords.map((permission) => permission.key));
    const missing = [...requested].filter((key) => !found.has(key));

    if (missing.length) {
      throw new BadRequestException(`Не найдены permission-key: ${missing.join(', ')}`);
    }

    await this.prisma.rolePermission.deleteMany({
      where: { roleId },
    });

    if (permissionRecords.length) {
      await this.prisma.rolePermission.createMany({
        data: permissionRecords.map((permission) => ({
          roleId,
          permissionId: permission.id,
        })),
      });
    }

    await this.auditService.log({
      actor,
      action: 'roles.permissions.update',
      entityType: 'Role',
      entityId: roleId,
      metadata: {
        role: role.name,
        permissions,
      },
    });

    return this.getRoles(actor);
  }

  async updatePassword(actor: AuthUser, id: string, dto: UpdateUserPasswordDto) {
    await this.ensureUserExists(id);
    const passwordHash = await argon2.hash(dto.password);
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash },
    });
    await this.auditService.log({
      actor,
      action: 'users.password',
      entityType: 'User',
      entityId: id,
      metadata: { resetByAdmin: true },
    });
    return { success: true };
  }

  async updateOwnPassword(actor: AuthUser, dto: UpdateUserPasswordDto) {
    if (!dto.password?.trim()) {
      throw new BadRequestException('Новый пароль не может быть пустым.');
    }

    const passwordHash = await argon2.hash(dto.password);
    await this.prisma.user.update({
      where: { id: actor.id },
      data: { passwordHash },
    });

    await this.auditService.log({
      actor,
      action: 'users.self.password',
      entityType: 'User',
      entityId: actor.id,
    });

    return { success: true };
  }

  async upsertSettings(actor: AuthUser, userId: string, dto: UpsertUserSettingsDto) {
    await this.ensureUserExists(userId);
    const settings = await this.prisma.userProfileSettings.upsert({
      where: { userId },
      update: dto,
      create: {
        userId,
        ...dto,
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.settings',
      entityType: 'User',
      entityId: userId,
      metadata: dto,
    });

    return settings;
  }

  async addSite(actor: AuthUser, userId: string, dto: CreateUserSiteDto) {
    await this.ensureUserExists(userId);
    const existing = await this.prisma.userSite.findFirst({
      where: {
        userId,
        domain: dto.domain,
      },
    });

    if (existing) {
      throw new BadRequestException('Сайт с таким доменом уже существует у этого пользователя.');
    }

    const site = await this.prisma.userSite.create({
      data: {
        userId,
        domain: dto.domain,
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.sites.create',
      entityType: 'User',
      entityId: userId,
      metadata: site,
    });

    return site;
  }

  async updateSite(actor: AuthUser, userId: string, siteId: string, dto: UpdateUserSiteDto) {
    await this.ensureUserExists(userId);
    const site = await this.prisma.userSite.findFirst({
      where: {
        id: siteId,
        userId,
      },
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const updated = await this.prisma.userSite.update({
      where: { id: siteId },
      data: {
        domain: dto.domain,
        copyOnlyLink: dto.copyOnlyLink,
        pageLinkEnabled: dto.pageLinkEnabled,
        playerPrimaryColor: dto.playerPrimaryColor,
        playerLogoText: dto.playerLogoText,
        customCssUrl: dto.customCssUrl,
        playerOptionsJson: dto.playerOptionsJson as any,
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.sites.update',
      entityType: 'User',
      entityId: userId,
      metadata: { siteId, ...dto },
    });

    return updated;
  }

  async removeSite(actor: AuthUser, userId: string, siteId: string) {
    await this.ensureUserExists(userId);
    await this.prisma.userSite.deleteMany({
      where: {
        id: siteId,
        userId,
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.sites.delete',
      entityType: 'User',
      entityId: userId,
      metadata: { siteId },
    });

    return { success: true };
  }

  async rotateApiKey(actor: AuthUser, userId: string) {
    await this.ensureUserExists(userId);
    await this.prisma.apiKey.deleteMany({
      where: {
        userId,
        name: 'Публичный API ключ',
      },
    });

    const rawKey = randomBytes(24).toString('hex');
    const keyHash = createHash('sha256').update(rawKey).digest('hex');
    const keyPrefix = rawKey.slice(0, 12);

    const key = await this.prisma.apiKey.create({
      data: {
        userId,
        name: 'Публичный API ключ',
        keyPrefix,
        keyHash,
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.api-key.rotate',
      entityType: 'User',
      entityId: userId,
      metadata: { apiKeyId: key.id, keyPrefix },
    });

    return {
      id: key.id,
      keyPrefix,
      value: rawKey,
      createdAt: key.createdAt,
    };
  }

  async remove(actor: AuthUser, id: string) {
    if (actor.id === id) {
      throw new BadRequestException('Нельзя удалить собственную учётную запись из админки.');
    }

    await this.ensureUserExists(id);
    await this.prisma.user.update({
      where: { id },
      data: {
        status: 'BANNED',
        deletedAt: new Date(),
      },
    });

    await this.auditService.log({
      actor,
      action: 'users.delete',
      entityType: 'User',
      entityId: id,
    });

    return { success: true };
  }

  private async ensureUserExists(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private assertRoleAssignmentAllowed(actor: AuthUser, roles: string[]) {
    if (!roles.length) {
      throw new BadRequestException('У пользователя должна быть назначена хотя бы одна роль.');
    }

    const actorIsSuperAdmin = actor.roles.includes('SUPER_ADMIN');
    if (!actorIsSuperAdmin && roles.includes('SUPER_ADMIN')) {
      throw new BadRequestException('Только super admin может назначать роль SUPER_ADMIN.');
    }
  }

  private canEditRolePermissions(actor: AuthUser, roleName: string) {
    if (actor.roles.includes('SUPER_ADMIN')) {
      return true;
    }

    return !SYSTEM_ROLE_NAMES.includes(roleName as (typeof SYSTEM_ROLE_NAMES)[number]);
  }

  private getRoleImmutableReason(actor: AuthUser, roleName: string) {
    if (actor.roles.includes('SUPER_ADMIN')) {
      return null;
    }

    if (roleName === 'SUPER_ADMIN') {
      return 'Только super admin может менять права роли SUPER_ADMIN.';
    }

    if (roleName === 'ADMIN') {
      return 'Только super admin может менять права роли ADMIN.';
    }

    return 'Эта роль защищена от редактирования.';
  }

  private serializeUser(user: any) {
    const { passwordHash: _passwordHash, refreshTokens: _refreshTokens, ...safeUser } = user;
    const rolePermissions = (safeUser.roles ?? []).map((entry: any) => ({
      ...entry,
      role: {
        ...entry.role,
        permissions: (entry.role.permissions ?? []).map((permissionEntry: any) => permissionEntry.permission),
      },
    }));

    return {
      ...safeUser,
      roles: rolePermissions,
      permissions: Array.from(
        new Set(
          rolePermissions.flatMap((entry: any) => (entry.role.permissions ?? []).map((permission: any) => permission.key)),
        ),
      ),
    };
  }
}
