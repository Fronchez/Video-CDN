import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { VideosService } from './videos.service';
import { CdnService } from './cdn.service';
import { AnalyticsService } from './analytics.service';
import { MetricsService } from './metrics.service';
import { AuthUser } from './types';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';
import { SettingsService } from './settings.service';

type PlaybackRequestOptions = {
  host?: string;
  referrer?: string;
  password?: string;
  jwt?: string;
  asset?: string;
  country?: string;
  site?: string;
};

type ResolvedPrerollAd = {
  adSlot: number;
  enabled: boolean;
  title: string;
  mediaUrl: string | null;
  clickUrl: string | null;
  ctaText: string | null;
  skipAfterSeconds: number;
};

type ResolvedSiteOptions = {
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

const DEFAULT_SITE_OPTIONS: ResolvedSiteOptions = {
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

const BACKGROUND_MODES = ['minimal', 'poster', 'cinema'] as const;
const QUALITY_MODES = ['auto', '360p', '480p', '720p', '1080p'] as const;
const PLAYBACK_RATES = ['0.75', '1', '1.25', '1.5', '1.75', '2'] as const;
type PlaybackVariantInfo = { label: string; width: number; height: number; bitrateKbps: number; manifestType: string; url: string };
type AssetTokenPayload = { publicId?: string; tokenType?: string; window?: number };
type GeoRule = {
  blockedCountries: string[];
  episodesText?: string | null;
  appliesToSeriesContainer?: boolean;
};

@Injectable()
export class PlayerService {
  private readonly contextCache = new Map<string, { expiresAt: number; value: any }>();
  private readonly viewCountCache = new Map<string, { expiresAt: number; value: number }>();
  private readonly timelineCache = new Map<string, { expiresAt: number; value: Array<{ timeSeconds: number; fileName: string }> }>();
  private readonly posterCache = new Map<string, { expiresAt: number; value: { bucketName: string; objectKey: string; contentType: string } }>();
  private readonly hlsVariantCache = new Map<string, { expiresAt: number; value: { bucketName: string; playlistPath: string; segmentPath: string } }>();
  private readonly mp4VariantCache = new Map<string, { expiresAt: number; value: { bucketName: string; objectKey: string; contentType: string } }>();
  private readonly fallbackCache = new Map<string, { expiresAt: number; value: { bucketName: string; objectKey: string; contentType: string } }>();

  constructor(
    private readonly videosService: VideosService,
    private readonly cdnService: CdnService,
    private readonly analyticsService: AnalyticsService,
    private readonly jwtService: JwtService,
    private readonly metricsService: MetricsService,
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly settingsService: SettingsService,
  ) {}

  async getConfig(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    const context = (await this.resolvePlaybackContext(publicIdOrSlug, options)) as any;
    const video = context.activeVideo;
    const embedTarget = context.requestedVideo.isSeriesContainer ? context.requestedVideo : video;
    const source = await this.cdnService.selectNodeForVideo(video.id);
    const viewCount = await this.getCachedViewCount(video.id);

    void this.analyticsService
      .recordView(video.id, {
        referrer: options.referrer,
      })
      .catch(() => undefined);
    this.metricsService.incrementPlayback(video.id);

    const embedToken = await this.jwtService.signAsync(
      { sub: embedTarget.id, publicId: embedTarget.publicId, tokenType: 'embed' },
      { secret: process.env.JWT_EMBED_SECRET, expiresIn: '30m' },
    );
    const assetToken = await this.createAssetToken(video.publicId);
    const timelinePreviews = await this.getTimelinePreviews(video.publicId, video.userId, video.slug, options, assetToken);
    const hlsMaster =
      source?.hlsMaster && options.jwt
        ? this.withAssetQuery(source.hlsMaster, options, assetToken)
        : source?.hlsMaster
          ? this.withAssetQuery(source.hlsMaster, options, assetToken)
          : null;
    const webBase = this.getWebBaseUrl();
    const playerBase = this.getPlayerBaseUrl();
    const pageUrl = `${webBase}/videos/${embedTarget.slug ?? video.slug}`;

    return {
      video: {
        id: video.publicId,
        title: video.title,
        episodeTitle: video.episodeTitle,
        dubbingLabel: video.dubbingLabel,
        ageRating: video.ageRating,
        ageRestriction: (video as any).ageRestriction ?? null,
        description: video.description,
        originalTitle: video.originalTitle,
        releaseYear: video.releaseYear,
        viewCount,
        poster: this.buildAssetUrl(video.publicId, 'poster', options, assetToken),
        durationSeconds: video.durationSeconds,
        timelinePreviews: context.siteConfig.showTimelinePreview ? timelinePreviews : [],
        externalLinks: this.buildExternalLinks(video),
      },
      series: context.seriesPayload,
      playback: {
        hlsMaster,
        hls: (source?.variants.filter((variant: PlaybackVariantInfo) => variant.manifestType === 'HLS') ?? []) as PlaybackVariantInfo[],
        sources: ((source?.variants.filter((variant: PlaybackVariantInfo) => variant.manifestType === 'MP4') ?? []) as PlaybackVariantInfo[])
          .sort((left: PlaybackVariantInfo, right: PlaybackVariantInfo) => left.height - right.height)
          .map((variant: PlaybackVariantInfo) => ({
            ...variant,
            url: this.buildAssetUrl(video.publicId, `mp4/${encodeURIComponent(variant.label)}`, options, assetToken),
          })),
        fallbackOrigin: source?.fallbackOrigin ? this.buildAssetUrl(video.publicId, 'source', options, assetToken) : null,
      },
      embed: {
        token: embedToken,
        pageUrl,
        iframeCode: `<iframe src="${playerBase}/embed/${embedTarget.publicId}?token=${embedToken}" width="960" height="540" frameborder="0" allowfullscreen></iframe>`,
      },
      advertising: await this.getPrerollAdvertisingConfig(),
      ui: {
        autoplay: video.embedSettings?.autoplay ?? false,
        muted: context.siteConfig.defaultMuted || (video.embedSettings?.muted ?? false),
        controls: video.embedSettings?.controls ?? true,
        loop: video.embedSettings?.loop ?? false,
        disableDownload: video.embedSettings?.disableDownload ?? true,
        primaryColor: context.site?.playerPrimaryColor ?? video.embedSettings?.primaryColor ?? '#ff6b2c',
        logoText: context.site?.playerLogoText ?? video.embedSettings?.logoText ?? 'Video CDN',
        watermarkText: context.siteConfig.showWatermark
          ? context.siteConfig.watermarkText || video.embedSettings?.watermarkText || null
          : null,
        customCssUrl: context.site?.customCssUrl ?? null,
        pageLinkEnabled: context.site?.pageLinkEnabled ?? true,
        copyOnlyLink: context.site?.copyOnlyLink ?? false,
        showLogo: context.siteConfig.showLogo,
        showTitle: context.siteConfig.showTitle,
        showEpisodeTitle: context.siteConfig.showEpisodeTitle,
        showDescription: context.siteConfig.showDescription,
        showExternalLinks: context.siteConfig.showExternalLinks,
        showKinopoiskLink: context.siteConfig.showKinopoiskLink,
        showImdbLink: context.siteConfig.showImdbLink,
        showWorldArtLink: context.siteConfig.showWorldArtLink,
        showShikimoriLink: context.siteConfig.showShikimoriLink,
        showMdlLink: context.siteConfig.showMdlLink,
        showSeasonSelector: context.siteConfig.showSeasonSelector,
        showEpisodeSelector: context.siteConfig.showEpisodeSelector,
        showDubbingSelector: context.siteConfig.showDubbingSelector,
        showQualitySelector: context.siteConfig.showQualitySelector,
        showSpeedSelector: context.siteConfig.showSpeedSelector,
        showSubtitlesButton: context.siteConfig.showSubtitlesButton,
        showPipButton: context.siteConfig.showPipButton,
        showTheaterButton: context.siteConfig.showTheaterButton,
        showFullscreenButton: context.siteConfig.showFullscreenButton,
        showTimelinePreview: context.siteConfig.showTimelinePreview,
        showShareButton: context.siteConfig.showShareButton,
        showWatermark: context.siteConfig.showWatermark,
        enableDoubleTapSeek: context.siteConfig.enableDoubleTapSeek,
        enableKeyboardShortcuts: context.siteConfig.enableKeyboardShortcuts,
        enableBackgroundPreload: context.siteConfig.enableBackgroundPreload,
        enableAutoNextEpisode: context.siteConfig.enableAutoNextEpisode,
        autoNextDelaySeconds: context.siteConfig.autoNextDelaySeconds,
        controlsOpacity: context.siteConfig.controlsOpacity,
        backgroundMode: context.siteConfig.backgroundMode,
        defaultQuality: context.siteConfig.defaultQuality,
        defaultPlaybackRate: context.siteConfig.defaultPlaybackRate,
      },
      subtitles: video.subtitles,
      variants: video.variants,
    };
  }

  private async getTimelinePreviews(
    publicId: string,
    userId: string,
    slug: string,
    options: PlaybackRequestOptions,
    assetToken?: string,
  ) {
    const cacheKey = `${publicId}:${userId}:${slug}`;
    const cached = this.timelineCache.get(cacheKey);
    let previewsIndex = cached?.expiresAt && cached.expiresAt > Date.now() ? cached.value : null;

    if (!previewsIndex) {
      const bucket = process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public';
      const prefix = `videos/${userId}/${slug}/timeline/`;
      const keys = await this.storageService.listObjectKeys(bucket, prefix);
      previewsIndex = keys
        .filter((key) => key.endsWith('.jpg'))
        .sort()
        .map((key) => {
          const fileName = key.split('/').pop() ?? '';
          const timeSeconds = Number.parseInt(fileName.replace('.jpg', ''), 10);
          if (!Number.isFinite(timeSeconds)) {
            return null;
          }
          return { timeSeconds, fileName };
        })
        .filter((item): item is { timeSeconds: number; fileName: string } => Boolean(item));

      this.timelineCache.set(cacheKey, {
        expiresAt: Date.now() + 60_000,
        value: previewsIndex,
      });
    }

    return previewsIndex.map(({ timeSeconds, fileName }) => {
      return {
        timeSeconds,
        url: this.buildAssetUrl(publicId, `timeline/${encodeURIComponent(fileName)}`, options, assetToken),
      };
    });
  }

  async getHlsMasterPlaylist(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    const video = context.activeVideo;
    await this.assertAssetAccess(video.publicId, options);
    const validVariants = await this.getCachedHlsVariants(video.id);

    const mediaBase = this.getMediaBaseUrl();
    const query = new URLSearchParams();
    if (options.jwt) {
      query.set('jwt', options.jwt);
    }
    if (options.asset) {
      query.set('asset', options.asset);
    }
    if (options.password) {
      query.set('password', options.password);
    }
    if (options.site) {
      query.set('site', options.site);
    }
    const suffix = query.toString() ? `?${query.toString()}` : '';

    const lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS'];
    for (const variant of validVariants) {
      lines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${variant.bitrateKbps * 1000},RESOLUTION=${variant.width}x${variant.height},NAME="${variant.label}",CODECS="avc1.64001f,mp4a.40.2"`,
      );
      lines.push(`${mediaBase}/player/${video.publicId}/hls/${variant.label}.m3u8${suffix}`);
    }

    return lines.join('\n');
  }

  async getHlsVariantPlaylist(publicIdOrSlug: string, label: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    const video = context.activeVideo;
    await this.assertAssetAccess(video.publicId, options);
    const variant = await this.getCachedHlsVariant(video.id, label);
    if (!variant) {
      throw new ForbiddenException('HLS variant unavailable');
    }

    const playlist = await this.storageService.getObjectText(variant.bucketName, variant.playlistPath);
    const prefix = variant.segmentPath.endsWith('/') ? variant.segmentPath.slice(0, -1) : variant.segmentPath;

    const lines = await Promise.all(
      playlist.split('\n').map(async (line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
          return line;
        }

        const objectKey = `${prefix}/${trimmed}`;
        void objectKey;
        return this.buildAssetUrl(video.publicId, `hls/${encodeURIComponent(label)}/${encodeURIComponent(trimmed)}`, options, options.asset);
      }),
    );

    return lines.join('\n');
  }

  async getPosterAsset(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    await this.assertAssetAccess(context.activeVideo.publicId, options);
    const asset = await this.getCachedPoster(context.activeVideo.id);
    if (!asset) {
      throw new ForbiddenException('Poster unavailable');
    }

    return asset;
  }

  async getTimelineAsset(publicIdOrSlug: string, fileName: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    await this.assertAssetAccess(context.activeVideo.publicId, options);
    return {
      bucketName: process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public',
      objectKey: `videos/${context.activeVideo.userId}/${context.activeVideo.slug}/timeline/${fileName}`,
      contentType: 'image/jpeg',
    };
  }

  async getMp4Asset(publicIdOrSlug: string, label: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    await this.assertAssetAccess(context.activeVideo.publicId, options);
    const variant = await this.getCachedMp4Variant(context.activeVideo.id, label);
    if (!variant) {
      throw new ForbiddenException('MP4 variant unavailable');
    }

    return variant;
  }

  async getFallbackSourceAsset(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    await this.assertAssetAccess(context.activeVideo.publicId, options);
    const fallback = await this.getCachedFallbackSource(context.activeVideo.id);
    if (!fallback) {
      throw new ForbiddenException('Playback source unavailable');
    }

    return fallback;
  }

  async getHlsSegmentAsset(publicIdOrSlug: string, label: string, fileName: string, options: PlaybackRequestOptions) {
    const context = await this.resolvePlaybackContext(publicIdOrSlug, options);
    await this.assertAssetAccess(context.activeVideo.publicId, options);
    const variant = await this.getCachedHlsVariant(context.activeVideo.id, label);
    if (!variant) {
      throw new ForbiddenException('HLS segment unavailable');
    }

    return {
      bucketName: variant.bucketName,
      objectKey: `${variant.segmentPath}/${fileName}`,
      contentType: fileName.endsWith('.ts') ? 'video/mp2t' : 'application/octet-stream',
    };
  }

  async getPreview(publicIdOrSlug: string, actor: AuthUser) {
    const video = (await this.videosService.getByPublicId(publicIdOrSlug, actor, true)) as any;
    const previewTarget = video.isSeriesContainer
      ? await this.prisma.video.findFirst({
          where: {
            parentSeriesId: video.id,
            status: 'READY',
            deletedAt: null,
          },
          orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { createdAt: 'asc' }],
        })
      : video;

    const isPublicPreview = video.status === 'READY' && ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'].includes(video.accessLevel);
    const canPreview =
      isPublicPreview || video.userId === actor.id || actor.roles.some((role) => ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'].includes(role));

    if (!canPreview) {
      throw new ForbiddenException('Preview access denied');
    }

    if (video.isSeriesContainer && !previewTarget) {
      return {
        ready: false,
        message: 'У сериала пока нет готовых эпизодов для предпросмотра.',
      };
    }

    const source = await this.cdnService.selectNodeForVideo((previewTarget ?? video).id);
    const hasPlayableSource = Boolean(source?.fallbackOrigin || source?.variants.length);

    if (!hasPlayableSource) {
      return {
        ready: false,
        message: 'Предпросмотр станет доступен после завершения обработки видео.',
      };
    }

    const playerBase = this.getPlayerBaseUrl();

    if (isPublicPreview) {
      return {
        ready: true,
        url: `${playerBase}/embed/${video.publicId}`,
        title: video.title,
      };
    }

    const playbackToken = await this.jwtService.signAsync(
      { sub: video.id, publicId: video.publicId, tokenType: 'playback-preview' },
      { secret: process.env.JWT_PLAYBACK_SECRET, expiresIn: '30m' },
    );

    return {
      ready: true,
      url: `${playerBase}/embed/${video.publicId}?token=${playbackToken}`,
      title: video.title,
    };
  }

  private async assertPlaybackAccess(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    const video = (await this.videosService.getByPublicId(publicIdOrSlug, undefined, true)) as any;

    if (video.status !== 'READY') {
      throw new ForbiddenException('Video unavailable');
    }
    if (!video.allowEmbed) {
      throw new ForbiddenException('Embed disabled');
    }

    const allowedDomains = Array.isArray(video.embedSettings?.allowedDomainsJson)
      ? (video.embedSettings?.allowedDomainsJson as string[])
      : [];
    if (video.accessLevel === 'DOMAIN_RESTRICTED' && options.host && allowedDomains.length && !allowedDomains.includes(options.host)) {
      throw new ForbiddenException('Domain not allowed');
    }

    if (video.accessLevel === 'PRIVATE' && !options.jwt) {
      throw new UnauthorizedException('Private video token required');
    }

    if (video.accessLevel === 'PRIVATE' && options.jwt) {
      await this.jwtService.verifyAsync(options.jwt, { secret: process.env.JWT_PLAYBACK_SECRET });
    }

    if (video.accessLevel === 'PASSWORD_PROTECTED') {
      const ok = await this.videosService.verifyPassword(video.id, options.password);
      if (!ok) {
        throw new UnauthorizedException('Video password invalid');
      }
    }

    await this.assertGeoAccess(video, options);

    return video;
  }

  private async assertGeoAccess(video: any, options: PlaybackRequestOptions) {
    const requestCountry = this.normalizeCountryCode(options.country);
    if (!requestCountry) {
      return;
    }

    const globalBlockedCountries = await this.settingsService.getPlatformValue<string[]>('playerGeoBlockedCountries', []);
    const blockedByPlatform = this.isCountryBlocked(requestCountry, globalBlockedCountries);
    const rules: GeoRule[] = [
      {
        blockedCountries: this.normalizeCountryList(video.embedSettings?.geoBlockedCountriesJson),
        episodesText: video.geoBlockedEpisodesText,
        appliesToSeriesContainer: Boolean(video.isSeriesContainer),
      },
    ];

    if (video.parentSeriesId) {
      const parentSeries = await this.prisma.video.findUnique({
        where: { id: video.parentSeriesId },
        include: { embedSettings: true },
      });

      if (parentSeries) {
        rules.push({
          blockedCountries: this.normalizeCountryList(parentSeries.embedSettings?.geoBlockedCountriesJson),
          episodesText: parentSeries.geoBlockedEpisodesText,
          appliesToSeriesContainer: false,
        });
      }
    }

    const blockedByVideo = rules.some((rule) => {
      if (!this.isCountryBlocked(requestCountry, rule.blockedCountries)) {
        return false;
      }

      if (video.isSeriesContainer && !this.isAllEpisodesRule(rule.episodesText)) {
        return false;
      }

      if (rule.appliesToSeriesContainer) {
        return true;
      }

      return this.matchesGeoEpisodeRule(video, rule.episodesText);
    });

    if (blockedByVideo || blockedByPlatform) {
      const message = await this.settingsService.getPlatformValue<string>(
        'playerGeoBlockMessage',
        'Воспроизведение недоступно в вашем регионе.',
      );
      throw new ForbiddenException(message);
    }
  }

  private normalizeCountryCode(value?: string | null) {
    const normalized = String(value ?? '')
      .split(',')[0]
      .trim()
      .toUpperCase();
    return /^[A-Z]{2}$/.test(normalized) || normalized === 'ALL' ? normalized : '';
  }

  private normalizeCountryList(value: unknown) {
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .map((item) => this.normalizeCountryCode(String(item)))
      .filter(Boolean);
  }

  private isCountryBlocked(country: string, blockedCountries: unknown) {
    const countries = this.normalizeCountryList(blockedCountries);
    return countries.includes('ALL') || countries.includes(country);
  }

  private isAllEpisodesRule(value?: string | null) {
    const normalized = String(value ?? '').trim().toLowerCase();
    return !normalized || ['all', 'all episodes', 'все', 'все серии', 'all series'].includes(normalized);
  }

  private matchesGeoEpisodeRule(video: any, value?: string | null) {
    if (this.isAllEpisodesRule(value)) {
      return true;
    }

    const episodeNumber = Number(video.episodeNumber);
    if (!Number.isFinite(episodeNumber)) {
      return true;
    }

    const normalized = String(value ?? '').toLowerCase();
    const ranges = normalized.match(/\d+\s*(?:-|–|—|to|по)\s*\d+|\d+/g) ?? [];
    if (!ranges.length) {
      return false;
    }

    return ranges.some((range) => {
      const numbers = range.match(/\d+/g)?.map(Number).filter(Number.isFinite) ?? [];
      if (numbers.length >= 2) {
        const [start, end] = numbers[0] <= numbers[1] ? numbers : [numbers[1], numbers[0]];
        return episodeNumber >= start && episodeNumber <= end;
      }
      return numbers[0] === episodeNumber;
    });
  }

  private buildAssetUrl(publicId: string, path: string, options: PlaybackRequestOptions, assetToken?: string | null) {
    const apiBase = this.getMediaBaseUrl();
    const query = new URLSearchParams();
    if (options.jwt) {
      query.set('jwt', options.jwt);
    }
    if (options.password) {
      query.set('password', options.password);
    }
    if (options.site) {
      query.set('site', options.site);
    }
    if (assetToken || options.asset) {
      query.set('asset', assetToken ?? options.asset ?? '');
    }
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return `${apiBase}/player-assets/${publicId}/${path}${suffix}`;
  }

  private getApiBaseUrl() {
    return process.env.API_PUBLIC_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`;
  }

  private getWebBaseUrl() {
    return process.env.WEB_PUBLIC_URL ?? `http://localhost:${process.env.WEB_PORT ?? 3000}`;
  }

  private getPlayerBaseUrl() {
    return process.env.PLAYER_PUBLIC_URL ?? `http://localhost:${process.env.PLAYER_PORT ?? 3001}`;
  }

  private getMediaBaseUrl() {
    return process.env.MEDIA_PUBLIC_URL ?? this.getApiBaseUrl();
  }

  private withAssetQuery(url: string, options: PlaybackRequestOptions, assetToken?: string | null) {
    const resolved = new URL(url);
    if (options.jwt) {
      resolved.searchParams.set('jwt', options.jwt);
    }
    if (options.password) {
      resolved.searchParams.set('password', options.password);
    }
    if (options.site) {
      resolved.searchParams.set('site', options.site);
    }
    if (assetToken) {
      resolved.searchParams.set('asset', assetToken);
    }
    return resolved.toString();
  }

  private async assertAssetAccess(publicId: string, options: PlaybackRequestOptions) {
    if (!options.asset) {
      throw new UnauthorizedException('Asset token required');
    }

    let payload: AssetTokenPayload | null = null;
    try {
      payload = await this.jwtService.verifyAsync(options.asset, { secret: process.env.JWT_PLAYBACK_SECRET });
    } catch {
      throw new UnauthorizedException('Asset token invalid');
    }

    if (payload?.tokenType !== 'asset' || payload.publicId !== publicId) {
      throw new ForbiddenException('Asset access denied');
    }

    const ttlSeconds = this.getAssetTokenTtlSeconds();
    const currentWindow = Math.floor(Date.now() / 1000 / ttlSeconds);
    if (typeof payload.window !== 'number' || payload.window < currentWindow - 1 || payload.window > currentWindow + 1) {
      throw new UnauthorizedException('Asset token expired');
    }

    const allowedHosts = new Set<string>();
    for (const rawUrl of [process.env.PLAYER_PUBLIC_URL, process.env.WEB_PUBLIC_URL]) {
      if (!rawUrl) continue;
      try {
        allowedHosts.add(new URL(rawUrl).host.toLowerCase());
      } catch {
        continue;
      }
    }

    const referrerHost = this.extractReferrerHost(options.referrer);
    if (allowedHosts.size && (!referrerHost || !allowedHosts.has(referrerHost))) {
      throw new ForbiddenException('Direct asset access denied');
    }
  }

  private extractReferrerHost(referrer?: string | null) {
    if (!referrer) {
      return null;
    }
    try {
      return new URL(referrer).host.toLowerCase();
    } catch {
      return null;
    }
  }

  private getAssetTokenTtlSeconds() {
    const parsed = Number(process.env.PLAYER_ASSET_TOKEN_TTL_SECONDS ?? 600);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 600;
  }

  private async createAssetToken(publicId: string) {
    const ttlSeconds = this.getAssetTokenTtlSeconds();
    const window = Math.floor(Date.now() / 1000 / ttlSeconds);
    return this.jwtService.signAsync(
      { publicId, tokenType: 'asset', window },
      { secret: process.env.JWT_PLAYBACK_SECRET, noTimestamp: true },
    );
  }

  private async resolvePlaybackContext(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    const cacheKey = this.buildContextCacheKey(publicIdOrSlug, options);
    const cached = this.contextCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const requestedVideo = (await this.assertPlaybackAccess(publicIdOrSlug, options)) as any;
    const activeVideo = requestedVideo.isSeriesContainer ? await this.resolveFirstEpisode(requestedVideo.id, options) : requestedVideo;
    const seriesRoot = requestedVideo.isSeriesContainer
      ? requestedVideo
      : activeVideo.parentSeriesId
        ? await this.prisma.video.findUnique({ where: { id: activeVideo.parentSeriesId } })
        : null;
    const seriesPayload = seriesRoot ? await this.buildSeriesPayload(seriesRoot.id, activeVideo.id) : null;
    const siteContext = await this.resolveSiteContext(activeVideo.userId, options);

    const resolved = {
      requestedVideo,
      activeVideo,
      seriesPayload,
      site: siteContext.site,
      siteConfig: siteContext.options,
    };

    this.contextCache.set(cacheKey, {
      expiresAt: Date.now() + 15_000,
      value: resolved,
    });

    return resolved;
  }

  private async resolveFirstEpisode(seriesId: string, options: PlaybackRequestOptions) {
    const episode = await this.prisma.video.findFirst({
      where: {
        parentSeriesId: seriesId,
        status: 'READY',
        deletedAt: null,
      },
      orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { createdAt: 'asc' }],
    } as any);

    if (!episode) {
      throw new ForbiddenException('У сериала пока нет готовых эпизодов для воспроизведения');
    }

    return this.assertPlaybackAccess(episode.publicId, options);
  }

  private async buildSeriesPayload(seriesId: string, activeVideoId: string) {
    const series = (await this.prisma.video.findUnique({
      where: { id: seriesId },
      include: {
        episodes: {
          where: {
            deletedAt: null,
          },
          orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { createdAt: 'asc' }],
        },
      },
    } as any)) as any;

    if (!series) {
      return null;
    }

    const seasonsMap = new Map<
      number,
      Map<
        number,
        {
          episodeNumber: number | null;
          title: string;
          episodeTitle: string | null;
          activeDubId: string | null;
          dubs: Array<{
            id: string;
            publicId: string;
            dubbingLabel: string | null;
            dubbingOrder: number | null;
            status: string;
            durationSeconds: number | null;
            active: boolean;
          }>;
        }
      >
    >();

    for (const episode of series.episodes) {
      const seasonNumber = episode.seasonNumber ?? 1;
      if (!seasonsMap.has(seasonNumber)) {
        seasonsMap.set(seasonNumber, new Map());
      }
      const episodeKey = episode.episodeNumber ?? 1;
      const seasonMap = seasonsMap.get(seasonNumber)!;
      if (!seasonMap.has(episodeKey)) {
        seasonMap.set(episodeKey, {
          episodeNumber: episode.episodeNumber,
          title: episode.title,
          episodeTitle: episode.episodeTitle,
          activeDubId: null,
          dubs: [],
        });
      }
      const entry = seasonMap.get(episodeKey)!;
      entry.dubs.push({
        id: episode.id,
        publicId: episode.publicId,
        dubbingLabel: episode.dubbingLabel,
        dubbingOrder: episode.dubbingOrder,
        status: episode.status,
        durationSeconds: episode.durationSeconds,
        active: episode.id === activeVideoId,
      });
      if (episode.id === activeVideoId) {
        entry.activeDubId = episode.id;
      }
    }

    return {
      id: series.publicId,
      title: series.title,
      activeEpisodeId: activeVideoId,
      seasons: Array.from(seasonsMap.entries())
        .sort((left, right) => left[0] - right[0])
        .map(([seasonNumber, episodes]) => ({
          seasonNumber,
          episodes: Array.from(episodes.values())
            .sort((left, right) => (left.episodeNumber ?? 0) - (right.episodeNumber ?? 0))
            .map((episode) => ({
              ...episode,
              dubs: episode.dubs.sort((left, right) => (left.dubbingOrder ?? 999) - (right.dubbingOrder ?? 999)),
            })),
        })),
    };
  }

  private async resolveSiteContext(userId: string, options: PlaybackRequestOptions) {
    const [profileSettings, sites] = await Promise.all([
      this.prisma.userProfileSettings.findUnique({ where: { userId } }),
      this.prisma.userSite.findMany({
        where: { userId },
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    const normalizedSite = this.normalizeSiteValue(options.site) ?? this.normalizeSiteFromReferrer(options.referrer);
    const matchedSite = (
      sites.find((site) => this.normalizeSiteValue(site.domain) === normalizedSite) ??
      sites.find((site) => this.normalizeSiteValue(site.domain) === normalizedSite?.replace(/^www\./, '')) ??
      sites.find((site) => this.normalizeSiteValue(site.domain) === (normalizedSite ? `www.${normalizedSite}` : null)) ??
      sites.find((site) => site.isPrimary) ??
      sites[0] ??
      null) as (typeof sites)[number] | null;

    const rawOptions = ((matchedSite?.playerOptionsJson as Record<string, unknown> | null) ?? {}) as Partial<ResolvedSiteOptions>;
    const normalizedBackgroundMode =
      typeof rawOptions.backgroundMode === 'string' && BACKGROUND_MODES.includes(rawOptions.backgroundMode as (typeof BACKGROUND_MODES)[number])
        ? rawOptions.backgroundMode
        : DEFAULT_SITE_OPTIONS.backgroundMode;
    const normalizedQuality =
      typeof rawOptions.defaultQuality === 'string' && QUALITY_MODES.includes(rawOptions.defaultQuality as (typeof QUALITY_MODES)[number])
        ? rawOptions.defaultQuality
        : DEFAULT_SITE_OPTIONS.defaultQuality;
    const normalizedRateCandidate =
      typeof rawOptions.defaultPlaybackRate === 'number'
        ? String(rawOptions.defaultPlaybackRate)
        : rawOptions.defaultPlaybackRate;
    const normalizedPlaybackRate =
      typeof normalizedRateCandidate === 'string' && PLAYBACK_RATES.includes(normalizedRateCandidate as (typeof PLAYBACK_RATES)[number])
        ? normalizedRateCandidate
        : DEFAULT_SITE_OPTIONS.defaultPlaybackRate;
    const normalizedAutoNextDelayCandidate =
      typeof rawOptions.autoNextDelaySeconds === 'string'
        ? Number.parseInt(rawOptions.autoNextDelaySeconds, 10)
        : typeof rawOptions.autoNextDelaySeconds === 'number'
          ? Math.trunc(rawOptions.autoNextDelaySeconds)
          : Number.NaN;
    const normalizedAutoNextDelay = Number.isFinite(normalizedAutoNextDelayCandidate)
      ? Math.min(30, Math.max(0, normalizedAutoNextDelayCandidate))
      : DEFAULT_SITE_OPTIONS.autoNextDelaySeconds;
    const normalizedControlsOpacityCandidate =
      typeof rawOptions.controlsOpacity === 'string'
        ? Number.parseInt(rawOptions.controlsOpacity, 10)
        : typeof rawOptions.controlsOpacity === 'number'
          ? Math.trunc(rawOptions.controlsOpacity)
          : Number.NaN;
    const normalizedControlsOpacity = Number.isFinite(normalizedControlsOpacityCandidate)
      ? Math.min(100, Math.max(0, normalizedControlsOpacityCandidate))
      : DEFAULT_SITE_OPTIONS.controlsOpacity;

    return {
      site: matchedSite,
      options: {
        ...DEFAULT_SITE_OPTIONS,
        showTitle: profileSettings?.playerTitleEnabled ?? DEFAULT_SITE_OPTIONS.showTitle,
        showShareButton: profileSettings?.playerShareEnabled ?? DEFAULT_SITE_OPTIONS.showShareButton,
        showKinopoiskLink: profileSettings?.playerKinopoiskEnabled ?? DEFAULT_SITE_OPTIONS.showKinopoiskLink,
        showImdbLink: profileSettings?.playerImdbEnabled ?? DEFAULT_SITE_OPTIONS.showImdbLink,
        showWorldArtLink: profileSettings?.playerWorldArtEnabled ?? DEFAULT_SITE_OPTIONS.showWorldArtLink,
        showShikimoriLink: profileSettings?.playerShikimoriEnabled ?? DEFAULT_SITE_OPTIONS.showShikimoriLink,
        ...rawOptions,
        backgroundMode: normalizedBackgroundMode,
        defaultQuality: normalizedQuality,
        defaultPlaybackRate: normalizedPlaybackRate,
        enableAutoNextEpisode:
          typeof rawOptions.enableAutoNextEpisode === 'boolean'
            ? rawOptions.enableAutoNextEpisode
            : DEFAULT_SITE_OPTIONS.enableAutoNextEpisode,
        autoNextDelaySeconds: normalizedAutoNextDelay,
        controlsOpacity: normalizedControlsOpacity,
        watermarkText:
          typeof rawOptions.watermarkText === 'string' ? rawOptions.watermarkText : DEFAULT_SITE_OPTIONS.watermarkText,
      } as ResolvedSiteOptions,
    };
  }

  private normalizeSiteValue(input?: string | null) {
    if (!input) {
      return null;
    }

    const raw = input.trim().toLowerCase();
    if (!raw) {
      return null;
    }

    try {
      return new URL(raw.includes('://') ? raw : `https://${raw}`).hostname.toLowerCase();
    } catch {
      return raw.replace(/^https?:\/\//, '').split('/')[0]?.split(':')[0] ?? null;
    }
  }

  private normalizeSiteFromReferrer(referrer?: string | null) {
    if (!referrer) {
      return null;
    }

    try {
      return new URL(referrer).hostname.toLowerCase();
    } catch {
      return null;
    }
  }

  private buildExternalLinks(video: any) {
    return {
      kinopoisk: video.kinopoiskId ? `https://www.kinopoisk.ru/film/${video.kinopoiskId}/` : null,
      imdb: video.imdbId ? `https://www.imdb.com/title/${video.imdbId}/` : null,
      shikimori: video.shikimoriId ? `https://shikimori.one/animes/${video.shikimoriId}` : null,
      worldArt: video.worldArtId
        ? (process.env.WORLDART_URL_TEMPLATE ?? 'https://www.world-art.ru/animation/animation.php?id={id}').replace(
            '{id}',
            String(video.worldArtId),
          )
        : null,
      mdl: video.mdlId ? `https://mydramalist.com/${video.mdlId}` : null,
    };
  }

  private async getPrerollAdvertisingConfig() {
    const [
      enabled,
      title,
      mediaUrl,
      clickUrl,
      ctaText,
      skipAfterSeconds,
      secondEnabled,
      secondTitle,
      secondMediaUrl,
      secondClickUrl,
      secondCtaText,
      secondSkipAfterSeconds,
    ] = await Promise.all([
      this.settingsService.getPlatformValue<boolean>('prerollAdsEnabled', false),
      this.settingsService.getPlatformValue<string>('prerollAdTitle', 'Реклама'),
      this.settingsService.getPlatformValue<string>('prerollAdMediaUrl', ''),
      this.settingsService.getPlatformValue<string>('prerollAdClickUrl', ''),
      this.settingsService.getPlatformValue<string>('prerollAdCtaText', 'Подробнее'),
      this.settingsService.getPlatformValue<number>('prerollSkipAfterSeconds', 5),
      this.settingsService.getPlatformValue<boolean>('prerollSecondAdEnabled', false),
      this.settingsService.getPlatformValue<string>('prerollSecondAdTitle', 'Реклама 2'),
      this.settingsService.getPlatformValue<string>('prerollSecondAdMediaUrl', ''),
      this.settingsService.getPlatformValue<string>('prerollSecondAdClickUrl', ''),
      this.settingsService.getPlatformValue<string>('prerollSecondAdCtaText', 'Подробнее'),
      this.settingsService.getPlatformValue<number>('prerollSecondSkipAfterSeconds', 5),
    ]);

    const prerolls: ResolvedPrerollAd[] = [
      {
        adSlot: 1,
        enabled: enabled && Boolean(mediaUrl?.trim()),
        title: title?.trim() || 'Реклама',
        mediaUrl: mediaUrl?.trim() || null,
        clickUrl: clickUrl?.trim() || null,
        ctaText: ctaText?.trim() || null,
        skipAfterSeconds: Math.min(10, Math.max(5, Math.trunc(skipAfterSeconds || 5))),
      },
      {
        adSlot: 2,
        enabled: secondEnabled && Boolean(secondMediaUrl?.trim()),
        title: secondTitle?.trim() || 'Реклама 2',
        mediaUrl: secondMediaUrl?.trim() || null,
        clickUrl: secondClickUrl?.trim() || null,
        ctaText: secondCtaText?.trim() || null,
        skipAfterSeconds: Math.min(10, Math.max(5, Math.trunc(secondSkipAfterSeconds || 5))),
      },
    ].filter((ad) => ad.enabled && ad.mediaUrl);

    return {
      enabled: prerolls.length > 0,
      cooldownMinutes: 40,
      prerolls,
    };
  }

  private buildContextCacheKey(publicIdOrSlug: string, options: PlaybackRequestOptions) {
    return [
      publicIdOrSlug,
      options.host ?? '',
      options.site ?? '',
      options.country ?? '',
      options.jwt ? 'jwt' : 'public',
      options.password ? 'password' : 'no-password',
    ].join('|');
  }

  private async getCachedViewCount(videoId: string) {
    const cached = this.viewCountCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const count = await this.prisma.videoView.count({ where: { videoId } });
    this.viewCountCache.set(videoId, {
      expiresAt: Date.now() + 30_000,
      value: count,
    });
    return count;
  }

  private async getCachedPoster(videoId: string) {
    const video = await this.prisma.video.findUnique({
      where: { id: videoId },
      include: { posters: true },
    });
    const primaryPoster = video?.posters.find((poster) => poster.isPrimary) ?? video?.posters[0];
    if (!primaryPoster) {
      return null;
    }

    return {
      bucketName: process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public',
      objectKey: primaryPoster.objectKey,
      contentType: this.detectPosterContentType(primaryPoster.objectKey),
    };
  }

  private detectPosterContentType(objectKey: string) {
    const lower = objectKey.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.avif')) return 'image/avif';
    if (lower.endsWith('.gif')) return 'image/gif';
    return 'image/jpeg';
  }

  private async getCachedHlsVariants(videoId: string) {
    const variants = await this.prisma.videoVariant.findMany({
      where: {
        videoId,
        manifestType: 'HLS',
      },
      include: {
        storageBucket: true,
      },
      orderBy: {
        height: 'asc',
      },
    });

    return variants.filter((variant) => Boolean(variant.storageBucket));
  }

  private async getCachedHlsVariant(videoId: string, label: string) {
    const cacheKey = `${videoId}:${label}`;
    const cached = this.hlsVariantCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const variant = await this.prisma.videoVariant.findFirst({
      where: {
        videoId,
        manifestType: 'HLS',
        label,
      },
      include: { storageBucket: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!variant?.storageBucket) {
      return null;
    }

    const value = {
      bucketName: variant.storageBucket.bucketName,
      playlistPath: variant.playlistPath,
      segmentPath: variant.segmentPath,
    };
    this.hlsVariantCache.set(cacheKey, {
      expiresAt: Date.now() + 60_000,
      value,
    });
    return value;
  }

  private async getCachedMp4Variant(videoId: string, label: string) {
    const cacheKey = `${videoId}:${label}`;
    const cached = this.mp4VariantCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const variant = await this.prisma.videoVariant.findFirst({
      where: {
        videoId,
        manifestType: 'MP4',
        label,
      },
      include: { storageBucket: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!variant?.storageBucket) {
      return null;
    }

    const value = {
      bucketName: variant.storageBucket.bucketName,
      objectKey: variant.playlistPath,
      contentType: 'video/mp4',
    };
    this.mp4VariantCache.set(cacheKey, {
      expiresAt: Date.now() + 60_000,
      value,
    });
    return value;
  }

  private async getCachedFallbackSource(videoId: string) {
    const cached = this.fallbackCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const video = await this.prisma.video.findUnique({
      where: { id: videoId },
      include: {
        originBucket: true,
        files: { include: { storageBucket: true } },
      },
    });
    const playbackFiles = (video?.files ?? [])
      .filter((file) => !file.isSource && file.mimeType === 'video/mp4')
      .sort((left, right) => right.objectKey.localeCompare(left.objectKey));
    const playbackFile = playbackFiles[0] ?? null;
    const bucketName = playbackFile?.storageBucket.bucketName ?? video?.originBucket?.bucketName;
    const objectKey = playbackFile?.objectKey ?? video?.sourceObjectKey;

    if (!bucketName || !objectKey) {
      return null;
    }

    const value = {
      bucketName,
      objectKey,
      contentType: 'video/mp4',
    };
    this.fallbackCache.set(videoId, {
      expiresAt: Date.now() + 60_000,
      value,
    });
    return value;
  }
}
