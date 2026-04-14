const PLACEHOLDER_PREFIXES = ['replace_me', 'changeme', 'change_me'];

export function isProduction() {
  return (process.env.NODE_ENV ?? 'development').toLowerCase() === 'production';
}

export function parseBoolean(value: string | undefined, fallback = false) {
  if (value === undefined) {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  return ['1', 'true', 'yes', 'on'].includes(normalized);
}

export function parseNumber(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseList(value: string | undefined, fallback: string[] = []) {
  if (!value?.trim()) {
    return fallback;
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isPlaceholderSecret(value: string | undefined) {
  if (!value?.trim()) {
    return true;
  }

  const normalized = value.trim().toLowerCase();
  return PLACEHOLDER_PREFIXES.some((prefix) => normalized.includes(prefix));
}

export function buildAllowedOrigins() {
  const explicitOrigins = parseList(process.env.CORS_ALLOWED_ORIGINS);
  if (explicitOrigins.length > 0) {
    return explicitOrigins;
  }

  if (isProduction()) {
    const appDomain = (process.env.APP_DOMAIN ?? '').trim();
    if (!appDomain) {
      return [];
    }

    return [`https://${appDomain}`, `https://www.${appDomain}`];
  }

  return ['http://localhost', 'http://127.0.0.1', 'http://localhost:3000', 'http://127.0.0.1:3000'];
}

export function validateProductionEnv() {
  if (!isProduction()) {
    return;
  }

  const requiredSecrets = [
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'JWT_EMBED_SECRET',
    'JWT_PLAYBACK_SECRET',
    'COOKIE_SECRET',
  ];

  const invalidSecrets = requiredSecrets.filter((key) => isPlaceholderSecret(process.env[key]));
  if (invalidSecrets.length > 0) {
    throw new Error(`Invalid production secrets: ${invalidSecrets.join(', ')}`);
  }

  if ((process.env.APP_DOMAIN ?? '').trim().length === 0) {
    throw new Error('APP_DOMAIN must be set in production');
  }

  const allowedOrigins = buildAllowedOrigins();
  if (allowedOrigins.length === 0) {
    throw new Error('CORS_ALLOWED_ORIGINS must be configured in production');
  }
}

export function getCookieOptions() {
  const secure = parseBoolean(process.env.COOKIE_SECURE, isProduction());
  const sameSite = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase() as 'lax' | 'strict' | 'none';
  const domain = process.env.COOKIE_DOMAIN?.trim() || undefined;

  return {
    httpOnly: true,
    secure,
    sameSite,
    domain,
    path: '/',
  } as const;
}
