import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UsersService } from '../users.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import {
  CreateUserDto,
  CreateUserSiteDto,
  UpdateSelfUserDto,
  UpdateRolePermissionsDto,
  UpdateUserDto,
  UpdateUserPasswordDto,
  UpdateUserRoleDto,
  UpdateUserSiteDto,
  UpsertUserSettingsDto,
} from '../dto';
import { CurrentUser } from '../decorators/current-user.decorator';
import { AuthUser } from '../types';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getCurrent(@CurrentUser() actor: AuthUser) {
    return this.usersService.getCurrent(actor.id);
  }

  @Patch('me')
  updateCurrent(@CurrentUser() actor: AuthUser, @Body() dto: UpdateSelfUserDto) {
    return this.usersService.updateSelf(actor, dto);
  }

  @Patch('me/password')
  updateCurrentPassword(@CurrentUser() actor: AuthUser, @Body() dto: UpdateUserPasswordDto) {
    return this.usersService.updateOwnPassword(actor, dto);
  }

  @Patch('me/settings')
  updateCurrentSettings(@CurrentUser() actor: AuthUser, @Body() dto: UpsertUserSettingsDto) {
    return this.usersService.upsertSettings(actor, actor.id, dto);
  }

  @Post('me/api-keys/rotate')
  rotateCurrentApiKey(@CurrentUser() actor: AuthUser) {
    return this.usersService.rotateApiKey(actor, actor.id);
  }

  @Post('me/sites')
  addCurrentSite(@CurrentUser() actor: AuthUser, @Body() dto: CreateUserSiteDto) {
    return this.usersService.addSite(actor, actor.id, dto);
  }

  @Patch('me/sites/:siteId')
  updateCurrentSite(@CurrentUser() actor: AuthUser, @Param('siteId') siteId: string, @Body() dto: UpdateUserSiteDto) {
    return this.usersService.updateSite(actor, actor.id, siteId, dto);
  }

  @Delete('me/sites/:siteId')
  removeCurrentSite(@CurrentUser() actor: AuthUser, @Param('siteId') siteId: string) {
    return this.usersService.removeSite(actor, actor.id, siteId);
  }

  @Get()
  @Roles(...ROLE_GROUPS.moderator)
  @Permissions(PERMISSIONS.usersRead)
  list(@Query('search') search?: string, @Query('status') status?: string) {
    return this.usersService.findAll({ search, status });
  }

  @Get('roles/list')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersRolesUpdate)
  getRoles(@CurrentUser() actor: AuthUser) {
    return this.usersService.getRoles(actor);
  }

  @Get('permissions/list')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersRolesUpdate)
  getPermissions() {
    return this.usersService.getPermissions();
  }

  @Post()
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersCreate)
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateUserDto) {
    return this.usersService.create(actor, dto);
  }

  @Get(':id')
  @Roles(...ROLE_GROUPS.moderator)
  @Permissions(PERMISSIONS.usersRead)
  getOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersUpdate)
  update(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.update(actor, id, dto);
  }

  @Patch(':id/roles')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersRolesUpdate)
  updateRoles(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: UpdateUserRoleDto) {
    return this.usersService.updateRoles(actor, id, dto.roles);
  }

  @Patch('roles/:roleId/permissions')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersRolesUpdate)
  updateRolePermissions(@CurrentUser() actor: AuthUser, @Param('roleId') roleId: string, @Body() dto: UpdateRolePermissionsDto) {
    return this.usersService.updateRolePermissions(actor, roleId, dto.permissions);
  }

  @Patch(':id/password')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersPasswordUpdate)
  updatePassword(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: UpdateUserPasswordDto) {
    return this.usersService.updatePassword(actor, id, dto);
  }

  @Patch(':id/settings')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersSettingsUpdate)
  updateSettings(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: UpsertUserSettingsDto) {
    return this.usersService.upsertSettings(actor, id, dto);
  }

  @Post(':id/api-keys/rotate')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersApiKeysRotate)
  rotateApiKey(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.usersService.rotateApiKey(actor, id);
  }

  @Post(':id/sites')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersSitesManage)
  addSite(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: CreateUserSiteDto) {
    return this.usersService.addSite(actor, id, dto);
  }

  @Patch(':id/sites/:siteId')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersSitesManage)
  updateSite(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Param('siteId') siteId: string,
    @Body() dto: UpdateUserSiteDto,
  ) {
    return this.usersService.updateSite(actor, id, siteId, dto);
  }

  @Delete(':id/sites/:siteId')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersSitesManage)
  removeSite(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Param('siteId') siteId: string) {
    return this.usersService.removeSite(actor, id, siteId);
  }

  @Delete(':id')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.usersDelete)
  remove(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.usersService.remove(actor, id);
  }
}
