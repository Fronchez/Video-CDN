export const roles = [
  'SUPER_ADMIN',
  'ADMIN',
  'MODERATOR',
  'UPLOADER',
  'USER',
] as const;

export type RoleName = (typeof roles)[number];

export const videoStatuses = [
  'UPLOADED',
  'QUEUED',
  'PROCESSING',
  'READY',
  'FAILED',
  'BLOCKED',
  'HIDDEN',
  'DELETED',
] as const;

export const accessLevels = [
  'PUBLIC',
  'UNLISTED',
  'PRIVATE',
  'ROLE_RESTRICTED',
  'PASSWORD_PROTECTED',
  'DOMAIN_RESTRICTED',
] as const;

export const defaultPlayerTheme = {
  primaryColor: '#ff6b2c',
  logoText: 'Video CDN',
};
