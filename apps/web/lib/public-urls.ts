function trimTrailingSlash(value: string) {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

export function getClientApiUrl() {
  if (typeof window === 'undefined') {
    return trimTrailingSlash(process.env.NEXT_INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000');
  }

  return trimTrailingSlash(process.env.NEXT_PUBLIC_API_URL ?? '/api');
}

export function getClientPlayerUrl() {
  return trimTrailingSlash(process.env.NEXT_PUBLIC_PLAYER_URL ?? '');
}

export function buildClientPlayerEmbedUrl(publicId: string) {
  const base = getClientPlayerUrl();
  return `${base}/embed/${publicId}`;
}
