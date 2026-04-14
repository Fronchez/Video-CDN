import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from './prisma.service';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { LoginDto, RegisterDto } from './dto';
import { AuditService } from './audit.service';
import { hasPermission } from './authz';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  private sha(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  async register(dto: RegisterDto, ipAddress?: string, userAgent?: string) {
    const passwordHash = await argon2.hash(dto.password);
    const userRole = await this.prisma.role.findUniqueOrThrow({ where: { name: 'USER' } });
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        name: dto.name,
        roles: {
          create: [{ roleId: userRole.id }],
        },
      },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });

    await this.auditService.log({
      action: 'auth.register',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email },
      ipAddress,
      userAgent,
    });

    return this.issueTokens(user, ipAddress, userAgent);
  }

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });

    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException(`User status ${user.status.toLowerCase()}`);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.auditService.log({
      action: 'auth.login',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return this.issueTokens(user, ipAddress, userAgent);
  }

  async refresh(refreshToken: string, ipAddress?: string, userAgent?: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    let payload: { sub: string };
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      if (error instanceof JsonWebTokenError || error instanceof TokenExpiredError) {
        throw new UnauthorizedException('Refresh token invalid');
      }
      throw error;
    }

    const tokenRecord = await this.prisma.refreshToken.findFirst({
      where: {
        userId: payload.sub,
        tokenHash: this.sha(refreshToken),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        user: {
          include: {
            roles: {
              include: {
                role: {
                  include: {
                    permissions: { include: { permission: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!tokenRecord) {
      throw new UnauthorizedException('Refresh token invalid');
    }

    await this.prisma.refreshToken.update({
      where: { id: tokenRecord.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(tokenRecord.user, ipAddress, userAgent);
  }

  async requestPasswordReset(email: string) {
    const rawToken = randomUUID();
    await this.prisma.passwordReset.create({
      data: {
        email: email.toLowerCase(),
        tokenHash: this.sha(rawToken),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    return { resetToken: rawToken };
  }

  async confirmPasswordReset(email: string, token: string, password: string) {
    const record = await this.prisma.passwordReset.findFirst({
      where: {
        email: email.toLowerCase(),
        tokenHash: this.sha(token),
        expiresAt: { gt: new Date() },
      },
    });
    if (!record) {
      throw new UnauthorizedException('Reset token invalid');
    }

    await this.prisma.user.update({
      where: { email: email.toLowerCase() },
      data: { passwordHash: await argon2.hash(password) },
    });
  }

  async me(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });
  }

  private extractAccessProfile(user: { id: string; email: string; roles: Array<{ role: { name: string; permissions?: Array<{ permission: { key: string } }> } }> }) {
    const roles = user.roles.map((entry) => entry.role.name);
    const permissions = Array.from(
      new Set(
        user.roles.flatMap((entry) => (entry.role.permissions ?? []).map((permissionEntry) => permissionEntry.permission.key)),
      ),
    );
    const expandedPermissions = hasPermission(permissions, '*') ? ['*'] : permissions;

    return {
      userId: user.id,
      email: user.email,
      roles,
      permissions: expandedPermissions,
    };
  }

  private async issueTokens(
    user: {
      id: string;
      email: string;
      roles: Array<{ role: { name: string; permissions?: Array<{ permission: { key: string } }> } }>;
    },
    ipAddress?: string,
    userAgent?: string,
  ) {
    const profile = this.extractAccessProfile(user);
    const accessToken = await this.jwtService.signAsync(
      { sub: profile.userId, email: profile.email, roles: profile.roles, permissions: profile.permissions, tokenType: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' },
    );
    const refreshToken = await this.jwtService.signAsync(
      { sub: profile.userId, email: profile.email, roles: profile.roles, permissions: profile.permissions, tokenType: 'refresh' },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: '30d' },
    );

    await this.prisma.refreshToken.create({
      data: {
        userId: profile.userId,
        tokenHash: this.sha(refreshToken),
        ipAddress,
        userAgent,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }
}
