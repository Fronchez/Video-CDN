export const ROLE_GROUPS = {
  admin: ['SUPER_ADMIN', 'ADMIN'] as const,
  moderator: ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'] as const,
  uploader: ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'UPLOADER'] as const,
  viewer: ['VIEWER', 'USER'] as const,
};

export const PERMISSIONS = {
  adminDashboardRead: 'admin.dashboard.read',
  analyticsRead: 'analytics.read',
  auditRead: 'audit.read',
  categoriesManage: 'categories.manage',
  categoriesRead: 'categories.read',
  cdnRead: 'cdn.read',
  importsPreview: 'imports.preview',
  importsRun: 'imports.run',
  settingsRead: 'settings.read',
  settingsManage: 'settings.manage',
  uploadsCreate: 'uploads.create',
  uploadsBinary: 'uploads.binary',
  uploadsComplete: 'uploads.complete',
  usersCreate: 'users.create',
  usersDelete: 'users.delete',
  usersRead: 'users.read',
  usersRolesUpdate: 'users.roles.update',
  usersUpdate: 'users.update',
  usersPasswordUpdate: 'users.password.update',
  usersSettingsUpdate: 'users.settings.update',
  usersApiKeysRotate: 'users.api-keys.rotate',
  usersSitesManage: 'users.sites.manage',
  videosCreate: 'videos.create',
  videosDeleteHard: 'videos.delete.hard',
  videosDeleteSoft: 'videos.delete.soft',
  videosEmbedUpdate: 'videos.embed.update',
  videosImportMetadata: 'videos.import.metadata',
  videosMetadataProvidersRead: 'videos.metadata.providers.read',
  videosMetadataResolve: 'videos.metadata.resolve',
  videosModerate: 'videos.moderate',
  videosReadAll: 'videos.read.all',
  videosReadOwn: 'videos.read.own',
  videosReadPublic: 'videos.read.public',
  videosRestore: 'videos.restore',
  videosUpdate: 'videos.update',
} as const;

export const ROLE_PERMISSION_GROUPS: Record<string, string[]> = {
  SUPER_ADMIN: ['*'],
  ADMIN: [
    PERMISSIONS.adminDashboardRead,
    PERMISSIONS.analyticsRead,
    PERMISSIONS.auditRead,
    PERMISSIONS.categoriesManage,
    PERMISSIONS.categoriesRead,
    PERMISSIONS.cdnRead,
    PERMISSIONS.importsPreview,
    PERMISSIONS.importsRun,
    PERMISSIONS.settingsRead,
    PERMISSIONS.settingsManage,
    PERMISSIONS.uploadsCreate,
    PERMISSIONS.uploadsBinary,
    PERMISSIONS.uploadsComplete,
    PERMISSIONS.usersCreate,
    PERMISSIONS.usersDelete,
    PERMISSIONS.usersRead,
    PERMISSIONS.usersRolesUpdate,
    PERMISSIONS.usersUpdate,
    PERMISSIONS.usersPasswordUpdate,
    PERMISSIONS.usersSettingsUpdate,
    PERMISSIONS.usersApiKeysRotate,
    PERMISSIONS.usersSitesManage,
    PERMISSIONS.videosCreate,
    PERMISSIONS.videosDeleteHard,
    PERMISSIONS.videosDeleteSoft,
    PERMISSIONS.videosEmbedUpdate,
    PERMISSIONS.videosImportMetadata,
    PERMISSIONS.videosMetadataProvidersRead,
    PERMISSIONS.videosMetadataResolve,
    PERMISSIONS.videosModerate,
    PERMISSIONS.videosReadAll,
    PERMISSIONS.videosReadOwn,
    PERMISSIONS.videosReadPublic,
    PERMISSIONS.videosRestore,
    PERMISSIONS.videosUpdate,
  ],
  MODERATOR: [
    PERMISSIONS.adminDashboardRead,
    PERMISSIONS.analyticsRead,
    PERMISSIONS.auditRead,
    PERMISSIONS.importsPreview,
    PERMISSIONS.importsRun,
    PERMISSIONS.uploadsCreate,
    PERMISSIONS.uploadsBinary,
    PERMISSIONS.uploadsComplete,
    PERMISSIONS.usersRead,
    PERMISSIONS.videosCreate,
    PERMISSIONS.videosDeleteSoft,
    PERMISSIONS.videosEmbedUpdate,
    PERMISSIONS.videosImportMetadata,
    PERMISSIONS.videosMetadataProvidersRead,
    PERMISSIONS.videosMetadataResolve,
    PERMISSIONS.videosModerate,
    PERMISSIONS.videosReadAll,
    PERMISSIONS.videosReadOwn,
    PERMISSIONS.videosReadPublic,
    PERMISSIONS.videosUpdate,
  ],
  UPLOADER: [
    PERMISSIONS.importsPreview,
    PERMISSIONS.importsRun,
    PERMISSIONS.uploadsCreate,
    PERMISSIONS.uploadsBinary,
    PERMISSIONS.uploadsComplete,
    PERMISSIONS.videosCreate,
    PERMISSIONS.videosEmbedUpdate,
    PERMISSIONS.videosImportMetadata,
    PERMISSIONS.videosMetadataProvidersRead,
    PERMISSIONS.videosMetadataResolve,
    PERMISSIONS.videosReadOwn,
    PERMISSIONS.videosReadPublic,
    PERMISSIONS.videosUpdate,
  ],
  VIEWER: [PERMISSIONS.videosReadPublic],
  USER: [PERMISSIONS.videosReadPublic],
};

export function hasAnyRole(userRoles: string[], allowedRoles: readonly string[]) {
  return allowedRoles.some((role) => userRoles.includes(role));
}

export function hasPermission(userPermissions: string[], permission: string) {
  return userPermissions.includes('*') || userPermissions.includes(permission);
}

export function isAdmin(userRoles: string[]) {
  return hasAnyRole(userRoles, ROLE_GROUPS.admin);
}

export function isModerator(userRoles: string[]) {
  return hasAnyRole(userRoles, ROLE_GROUPS.moderator);
}

export function canUploadContent(userRoles: string[]) {
  return hasAnyRole(userRoles, ROLE_GROUPS.uploader);
}
