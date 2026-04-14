export type PlayerCustomizationOptions = {
  showLogo: boolean;
  showTitle: boolean;
  showEpisodeTitle: boolean;
  showDescription: boolean;
  showExternalLinks: boolean;
  showKinopoiskLink: boolean;
  showImdbLink: boolean;
  showWorldArtLink: boolean;
  showShikimoriLink: boolean;
  showMdlLink: boolean;
  showSeasonSelector: boolean;
  showEpisodeSelector: boolean;
  showDubbingSelector: boolean;
  showQualitySelector: boolean;
  showSpeedSelector: boolean;
  showSubtitlesButton: boolean;
  showPipButton: boolean;
  showTheaterButton: boolean;
  showFullscreenButton: boolean;
  showTimelinePreview: boolean;
  showShareButton: boolean;
  showWatermark: boolean;
  enableDoubleTapSeek: boolean;
  enableKeyboardShortcuts: boolean;
  enableBackgroundPreload: boolean;
  enableAutoNextEpisode: boolean;
  autoNextDelaySeconds: number;
  controlsOpacity: number;
  defaultMuted: boolean;
  backgroundMode: 'minimal' | 'poster' | 'cinema';
  defaultQuality: 'auto' | '360p' | '480p' | '720p' | '1080p';
  defaultPlaybackRate: '0.75' | '1' | '1.25' | '1.5' | '1.75' | '2';
  watermarkText: string;
};

export type PlayerSiteForm = {
  domain: string;
  copyOnlyLink: boolean;
  pageLinkEnabled: boolean;
  playerPrimaryColor: string;
  playerLogoText: string;
  customCssUrl: string;
  playerOptionsJson: PlayerCustomizationOptions;
};

const backgroundModes = ['minimal', 'poster', 'cinema'] as const;
const qualityModes = ['auto', '360p', '480p', '720p', '1080p'] as const;
const playbackRates = ['0.75', '1', '1.25', '1.5', '1.75', '2'] as const;

function normalizeBackgroundMode(value: unknown): PlayerCustomizationOptions['backgroundMode'] {
  return typeof value === 'string' && backgroundModes.includes(value as (typeof backgroundModes)[number])
    ? (value as PlayerCustomizationOptions['backgroundMode'])
    : 'minimal';
}

function normalizeQuality(value: unknown): PlayerCustomizationOptions['defaultQuality'] {
  return typeof value === 'string' && qualityModes.includes(value as (typeof qualityModes)[number])
    ? (value as PlayerCustomizationOptions['defaultQuality'])
    : 'auto';
}

function normalizePlaybackRate(value: unknown): PlayerCustomizationOptions['defaultPlaybackRate'] {
  const normalized = typeof value === 'number' ? String(value) : value;
  return typeof normalized === 'string' && playbackRates.includes(normalized as (typeof playbackRates)[number])
    ? (normalized as PlayerCustomizationOptions['defaultPlaybackRate'])
    : '1';
}

function normalizeAutoNextDelay(value: unknown): number {
  const normalized =
    typeof value === 'string'
      ? Number.parseInt(value, 10)
      : typeof value === 'number'
        ? Math.trunc(value)
        : Number.NaN;

  if (!Number.isFinite(normalized)) {
    return 5;
  }

  return Math.min(30, Math.max(0, normalized));
}

function normalizeControlsOpacity(value: unknown): number {
  const normalized =
    typeof value === 'string'
      ? Number.parseInt(value, 10)
      : typeof value === 'number'
        ? Math.trunc(value)
        : Number.NaN;

  if (!Number.isFinite(normalized)) {
    return 72;
  }

  return Math.min(100, Math.max(0, normalized));
}

export const defaultPlayerCustomizationOptions: PlayerCustomizationOptions = {
  showLogo: true,
  showTitle: true,
  showEpisodeTitle: true,
  showDescription: false,
  showExternalLinks: true,
  showKinopoiskLink: true,
  showImdbLink: true,
  showWorldArtLink: false,
  showShikimoriLink: false,
  showMdlLink: false,
  showSeasonSelector: true,
  showEpisodeSelector: true,
  showDubbingSelector: true,
  showQualitySelector: true,
  showSpeedSelector: true,
  showSubtitlesButton: true,
  showPipButton: true,
  showTheaterButton: true,
  showFullscreenButton: true,
  showTimelinePreview: true,
  showShareButton: true,
  showWatermark: false,
  enableDoubleTapSeek: true,
  enableKeyboardShortcuts: true,
  enableBackgroundPreload: true,
  enableAutoNextEpisode: true,
  autoNextDelaySeconds: 5,
  controlsOpacity: 72,
  defaultMuted: false,
  backgroundMode: 'minimal',
  defaultQuality: 'auto',
  defaultPlaybackRate: '1',
  watermarkText: '',
};

export function createPlayerSiteForm(
  site?: Partial<Omit<PlayerSiteForm, 'playerOptionsJson'>> & { playerOptionsJson?: Partial<PlayerCustomizationOptions> },
): PlayerSiteForm {
  const options = (site?.playerOptionsJson ?? {}) as Partial<PlayerCustomizationOptions>;

  return {
    domain: site?.domain ?? '',
    copyOnlyLink: site?.copyOnlyLink ?? false,
    pageLinkEnabled: site?.pageLinkEnabled ?? true,
    playerPrimaryColor: site?.playerPrimaryColor ?? '#38bdf8',
    playerLogoText: site?.playerLogoText ?? 'Video CDN',
    customCssUrl: site?.customCssUrl ?? '',
    playerOptionsJson: {
      ...defaultPlayerCustomizationOptions,
      ...options,
      backgroundMode: normalizeBackgroundMode(options.backgroundMode),
      defaultQuality: normalizeQuality(options.defaultQuality),
      defaultPlaybackRate: normalizePlaybackRate(options.defaultPlaybackRate),
      enableAutoNextEpisode: options.enableAutoNextEpisode ?? defaultPlayerCustomizationOptions.enableAutoNextEpisode,
      autoNextDelaySeconds: normalizeAutoNextDelay(options.autoNextDelaySeconds),
      controlsOpacity: normalizeControlsOpacity(options.controlsOpacity),
      watermarkText: options.watermarkText ?? '',
    },
  };
}
