import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { UpdatePlatformSettingsDto } from './dto';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private hostnameFromUrl(value?: string) {
    if (!value) {
      return undefined;
    }

    try {
      return new URL(value).hostname;
    } catch {
      return undefined;
    }
  }

  private async setPlatformValue(key: string, value: unknown) {
    await this.prisma.platformSetting.upsert({
      where: { key },
      update: { valueJson: value as never },
      create: { key, valueJson: value as never },
    });
  }

  async getPlatformValue<T>(key: string, fallback: T): Promise<T> {
    const record = await this.prisma.platformSetting.findUnique({ where: { key } });
    return (record?.valueJson as T | null) ?? fallback;
  }

  getSettings() {
    return this.buildSettings(true);
  }

  getPublicSettings() {
    return this.buildSettings(false);
  }

  async updateSettings(dto: UpdatePlatformSettingsDto) {
    const updates: Array<[keyof UpdatePlatformSettingsDto, string, (value: unknown) => unknown]> = [
      ['brandingName', 'brandingName', (value) => String(value ?? '').trim()],
      ['brandingPrimaryColor', 'brandingPrimaryColor', (value) => String(value ?? '').trim()],
      ['appDomain', 'appDomain', (value) => String(value ?? '').trim()],
      ['apiPublicUrl', 'apiPublicUrl', (value) => String(value ?? '').trim()],
      ['webPublicUrl', 'webPublicUrl', (value) => String(value ?? '').trim()],
      ['playerPublicUrl', 'playerPublicUrl', (value) => String(value ?? '').trim()],
      ['kinopoiskApiKey', 'kinopoiskApiKey', (value) => String(value ?? '').trim()],
      ['kinopoiskApiUrl', 'kinopoiskApiUrl', (value) => String(value ?? '').trim()],
      ['omdbApiKey', 'omdbApiKey', (value) => String(value ?? '').trim()],
      ['omdbApiUrl', 'omdbApiUrl', (value) => String(value ?? '').trim()],
      ['mdlApiKey', 'mdlApiKey', (value) => String(value ?? '').trim()],
      ['mdlApiUrl', 'mdlApiUrl', (value) => String(value ?? '').trim()],
      ['worldArtUrlTemplate', 'worldArtUrlTemplate', (value) => String(value ?? '').trim()],
      ['shikimoriApiUrl', 'shikimoriApiUrl', (value) => String(value ?? '').trim()],
      [
        'defaultEmbedAllowedDomains',
        'defaultEmbedAllowedDomains',
        (value) => (Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : []),
      ],
      ['defaultEmbedAutoplay', 'defaultEmbedAutoplay', (value) => Boolean(value)],
      ['defaultEmbedMuted', 'defaultEmbedMuted', (value) => Boolean(value)],
      ['defaultEmbedLoop', 'defaultEmbedLoop', (value) => Boolean(value)],
      ['defaultEmbedDisableDownload', 'defaultEmbedDisableDownload', (value) => Boolean(value)],
      ['maxUploadMb', 'maxUploadMb', (value) => Number(value ?? 0)],
      [
        'playerGeoBlockedCountries',
        'playerGeoBlockedCountries',
        (value) => (Array.isArray(value) ? value.map((item) => String(item).trim().toUpperCase()).filter(Boolean) : []),
      ],
      ['playerGeoBlockMessage', 'playerGeoBlockMessage', (value) => String(value ?? '').trim()],
      ['prerollAdsEnabled', 'prerollAdsEnabled', (value) => Boolean(value)],
      ['prerollAdTitle', 'prerollAdTitle', (value) => String(value ?? '').trim()],
      ['prerollAdMediaUrl', 'prerollAdMediaUrl', (value) => String(value ?? '').trim()],
      ['prerollAdClickUrl', 'prerollAdClickUrl', (value) => String(value ?? '').trim()],
      ['prerollAdCtaText', 'prerollAdCtaText', (value) => String(value ?? '').trim()],
      ['prerollSkipAfterSeconds', 'prerollSkipAfterSeconds', (value) => Number(value ?? 5)],
      ['prerollSecondAdEnabled', 'prerollSecondAdEnabled', (value) => Boolean(value)],
      ['prerollSecondAdTitle', 'prerollSecondAdTitle', (value) => String(value ?? '').trim()],
      ['prerollSecondAdMediaUrl', 'prerollSecondAdMediaUrl', (value) => String(value ?? '').trim()],
      ['prerollSecondAdClickUrl', 'prerollSecondAdClickUrl', (value) => String(value ?? '').trim()],
      ['prerollSecondAdCtaText', 'prerollSecondAdCtaText', (value) => String(value ?? '').trim()],
      ['prerollSecondSkipAfterSeconds', 'prerollSecondSkipAfterSeconds', (value) => Number(value ?? 5)],
    ];

    for (const [dtoKey, storageKey, transform] of updates) {
      const rawValue = dto[dtoKey];
      if (rawValue !== undefined) {
        await this.setPlatformValue(storageKey, transform(rawValue));
      }
    }

    return this.buildSettings(true);
  }

  async buildSettings(includeSecrets: boolean) {
    const apiPublicUrlFallback = process.env.API_PUBLIC_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`;
    const webPublicUrlFallback = process.env.WEB_PUBLIC_URL ?? `http://localhost:${process.env.WEB_PORT ?? 3000}`;
    const playerPublicUrlFallback = process.env.PLAYER_PUBLIC_URL ?? `http://localhost:${process.env.PLAYER_PORT ?? 3001}`;
    const appDomainFallback = process.env.APP_DOMAIN ?? this.hostnameFromUrl(webPublicUrlFallback) ?? 'localhost';

    const [
      brandingName,
      brandingPrimaryColor,
      appDomain,
      apiPublicUrl,
      webPublicUrl,
      playerPublicUrl,
      kinopoiskApiKey,
      kinopoiskApiUrl,
      omdbApiKey,
      omdbApiUrl,
      mdlApiKey,
      mdlApiUrl,
      worldArtUrlTemplate,
      shikimoriApiUrl,
      defaultEmbedAllowedDomains,
      defaultEmbedAutoplay,
      defaultEmbedMuted,
      defaultEmbedLoop,
      defaultEmbedDisableDownload,
      maxUploadMb,
      playerGeoBlockedCountries,
      playerGeoBlockMessage,
      prerollAdsEnabled,
      prerollAdTitle,
      prerollAdMediaUrl,
      prerollAdClickUrl,
      prerollAdCtaText,
      prerollSkipAfterSeconds,
      prerollSecondAdEnabled,
      prerollSecondAdTitle,
      prerollSecondAdMediaUrl,
      prerollSecondAdClickUrl,
      prerollSecondAdCtaText,
      prerollSecondSkipAfterSeconds,
    ] = await Promise.all([
      this.getPlatformValue<string>('brandingName', 'Video CDN'),
      this.getPlatformValue<string>('brandingPrimaryColor', '#ff6b2c'),
      this.getPlatformValue<string>('appDomain', appDomainFallback),
      this.getPlatformValue<string>('apiPublicUrl', apiPublicUrlFallback),
      this.getPlatformValue<string>('webPublicUrl', webPublicUrlFallback),
      this.getPlatformValue<string>('playerPublicUrl', playerPublicUrlFallback),
      this.getPlatformValue<string>('kinopoiskApiKey', process.env.KINOPOISK_API_KEY ?? ''),
      this.getPlatformValue<string>(
        'kinopoiskApiUrl',
        process.env.KINOPOISK_API_URL ?? 'https://api.kinopoisk.dev/v1.4/movie',
      ),
      this.getPlatformValue<string>('omdbApiKey', process.env.OMDB_API_KEY ?? ''),
      this.getPlatformValue<string>('omdbApiUrl', process.env.OMDB_API_URL ?? 'https://www.omdbapi.com'),
      this.getPlatformValue<string>('mdlApiKey', process.env.MDL_API_KEY ?? ''),
      this.getPlatformValue<string>('mdlApiUrl', process.env.MDL_API_URL ?? 'https://api.mydramalist.com/v1'),
      this.getPlatformValue<string>('worldArtUrlTemplate', process.env.WORLDART_URL_TEMPLATE ?? ''),
      this.getPlatformValue<string>('shikimoriApiUrl', process.env.SHIKIMORI_API_URL ?? 'https://shikimori.one/api'),
      this.getPlatformValue<string[]>(
        'defaultEmbedAllowedDomains',
        (process.env.DEFAULT_EMBED_ALLOWED_DOMAINS ?? '')
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      ),
      this.getPlatformValue<boolean>('defaultEmbedAutoplay', false),
      this.getPlatformValue<boolean>('defaultEmbedMuted', false),
      this.getPlatformValue<boolean>('defaultEmbedLoop', false),
      this.getPlatformValue<boolean>('defaultEmbedDisableDownload', true),
      this.getPlatformValue<number>('maxUploadMb', Number(process.env.MAX_UPLOAD_MB ?? 4096)),
      this.getPlatformValue<string[]>('playerGeoBlockedCountries', []),
      this.getPlatformValue<string>('playerGeoBlockMessage', 'Воспроизведение недоступно в вашем регионе.'),
      this.getPlatformValue<boolean>('prerollAdsEnabled', false),
      this.getPlatformValue<string>('prerollAdTitle', 'Реклама'),
      this.getPlatformValue<string>('prerollAdMediaUrl', ''),
      this.getPlatformValue<string>('prerollAdClickUrl', ''),
      this.getPlatformValue<string>('prerollAdCtaText', 'Подробнее'),
      this.getPlatformValue<number>('prerollSkipAfterSeconds', 5),
      this.getPlatformValue<boolean>('prerollSecondAdEnabled', false),
      this.getPlatformValue<string>('prerollSecondAdTitle', 'Реклама 2'),
      this.getPlatformValue<string>('prerollSecondAdMediaUrl', ''),
      this.getPlatformValue<string>('prerollSecondAdClickUrl', ''),
      this.getPlatformValue<string>('prerollSecondAdCtaText', 'Подробнее'),
      this.getPlatformValue<number>('prerollSecondSkipAfterSeconds', 5),
    ]);

    const [totalImpressions, totalUniqueClicks, firstImpressions, firstUniqueClicks, secondImpressions, secondUniqueClicks] =
      await Promise.all([
        this.prisma.prerollEvent.count({ where: { eventType: 'IMPRESSION' } }),
        this.prisma.prerollEvent.groupBy({ by: ['visitorKey'], where: { eventType: 'CLICK' } }).then((rows) => rows.length),
        this.prisma.prerollEvent.count({ where: { eventType: 'IMPRESSION', adSlot: 1 } }),
        this.prisma.prerollEvent.groupBy({ by: ['visitorKey'], where: { eventType: 'CLICK', adSlot: 1 } }).then((rows) => rows.length),
        this.prisma.prerollEvent.count({ where: { eventType: 'IMPRESSION', adSlot: 2 } }),
        this.prisma.prerollEvent.groupBy({ by: ['visitorKey'], where: { eventType: 'CLICK', adSlot: 2 } }).then((rows) => rows.length),
      ]);

    return {
      branding: {
        name: brandingName,
        primaryColor: brandingPrimaryColor,
      },
      domains: {
        app: appDomain,
        api: apiPublicUrl,
        web: webPublicUrl,
        player: playerPublicUrl,
      },
      ...(includeSecrets
        ? {
            metadataProviders: {
              kinopoisk: {
                apiKey: kinopoiskApiKey,
                apiUrl: kinopoiskApiUrl,
              },
              omdb: {
                apiKey: omdbApiKey,
                apiUrl: omdbApiUrl,
              },
              mdl: {
                apiKey: mdlApiKey,
                apiUrl: mdlApiUrl,
              },
              worldArt: {
                urlTemplate: worldArtUrlTemplate,
              },
              shikimori: {
                apiUrl: shikimoriApiUrl,
              },
            },
          }
        : {}),
      embed: {
        defaultAllowedDomains: defaultEmbedAllowedDomains,
        defaults: {
          autoplay: defaultEmbedAutoplay,
          muted: defaultEmbedMuted,
          loop: defaultEmbedLoop,
          disableDownload: defaultEmbedDisableDownload,
        },
      },
      limits: {
        maxUploadMb,
      },
      playerGeo: {
        blockedCountries: playerGeoBlockedCountries,
        blockedMessage: playerGeoBlockMessage,
      },
      ads: {
        preroll: {
          enabled: prerollAdsEnabled,
          title: prerollAdTitle,
          mediaUrl: prerollAdMediaUrl,
          clickUrl: prerollAdClickUrl,
          ctaText: prerollAdCtaText,
          skipAfterSeconds: prerollSkipAfterSeconds,
          impressions: totalImpressions,
          uniqueClicks: totalUniqueClicks,
        },
        prerollSecond: {
          enabled: prerollSecondAdEnabled,
          title: prerollSecondAdTitle,
          mediaUrl: prerollSecondAdMediaUrl,
          clickUrl: prerollSecondAdClickUrl,
          ctaText: prerollSecondAdCtaText,
          skipAfterSeconds: prerollSecondSkipAfterSeconds,
        },
        stats: {
          totalImpressions,
          totalUniqueClicks,
          slots: [
            { adSlot: 1, impressions: firstImpressions, uniqueClicks: firstUniqueClicks },
            { adSlot: 2, impressions: secondImpressions, uniqueClicks: secondUniqueClicks },
          ],
        },
      },
    };
  }

  async getDefaultEmbedSettings() {
    const [allowedDomains, autoplay, muted, loop, disableDownload] = await Promise.all([
      this.getPlatformValue<string[]>(
        'defaultEmbedAllowedDomains',
        (process.env.DEFAULT_EMBED_ALLOWED_DOMAINS ?? '')
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      ),
      this.getPlatformValue<boolean>('defaultEmbedAutoplay', false),
      this.getPlatformValue<boolean>('defaultEmbedMuted', false),
      this.getPlatformValue<boolean>('defaultEmbedLoop', false),
      this.getPlatformValue<boolean>('defaultEmbedDisableDownload', true),
    ]);

    return {
      allowedDomainsJson: allowedDomains,
      autoplay,
      muted,
      loop,
      disableDownload,
    };
  }
}
