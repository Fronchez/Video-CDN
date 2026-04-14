export function detectVideoMimeType(file: File | { name: string; type?: string | null }) {
  const explicitType = (file.type ?? '').trim().toLowerCase();
  if (explicitType) {
    return explicitType;
  }

  const fileName = file.name.toLowerCase();
  if (fileName.endsWith('.mkv')) {
    return 'video/x-matroska';
  }
  if (fileName.endsWith('.mov')) {
    return 'video/quicktime';
  }
  if (fileName.endsWith('.webm')) {
    return 'video/webm';
  }

  return 'video/mp4';
}

export const SUPPORTED_VIDEO_ACCEPT = '.mp4,.mkv,.mov,.webm,video/mp4,video/x-matroska,video/webm,video/quicktime';
