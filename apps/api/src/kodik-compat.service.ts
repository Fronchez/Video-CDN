import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from './prisma.service';
import { AuditService } from './audit.service';

type CompatQuery = {
  token?: string;
  title?: string;
  q?: string;
  search?: string;
  query?: string;
  category?: string;
  type?: string;
  types?: string;
  limit?: number;
  page?: number;
  per_page?: number;
  year?: number;
  id?: string;
  slug?: string;
  imdb_id?: string;
  kinopoisk_id?: string;
  shikimori_id?: string;
  worldart_id?: string;
  mdl_id?: string;
};

type ViewerContext = {
  authorized: boolean;
  ownerId?: string;
  owner?: {
    id: string;
    name: string;
    email: string;
  } | null;
};

type CompatDeniedResponse = {
  ok: false;
  error: 'access_denied';
  message: string;
};

@Injectable()
export class KodikCompatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async categories() {
    const context = await this.resolveViewerContext();
    if (!context.authorized) {
      await this.logCompatRequest('compat.kodik.categories.denied', context, {});
      return this.accessDenied();
    }

    await this.logCompatRequest('compat.kodik.categories', context, {});

    const categories = await this.prisma.category.findMany({
      where: { visible: true },
      include: {
        children: {
          where: { visible: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return {
      ok: true,
      total: categories.length,
      results: categories.map((category) => ({
        id: category.id,
        title: category.name,
        slug: category.slug,
        description: category.description,
        parent_id: category.parentId,
        subcategories: category.children.map((child) => ({
          id: child.id,
          title: child.name,
          slug: child.slug,
        })),
      })),
    };
  }

  async search(query: CompatQuery) {
    const context = await this.resolveViewerContext(query.token);
    if (!context.authorized) {
      await this.logCompatRequest('compat.kodik.search.denied', context, this.redactQuery(query));
      return this.accessDenied();
    }

    await this.logCompatRequest('compat.kodik.search', context, this.redactQuery(query));

    const limit = this.normalizeLimit(query.limit ?? query.per_page);
    const page = Math.max(1, Number(query.page ?? 1));
    const offset = (page - 1) * limit;
    const searchTerm = (query.search ?? query.q ?? query.query ?? query.title ?? '').trim();
    const types = this.normalizeTypes(query.type ?? query.types);
    const category = query.category?.trim().toLowerCase();

    const rows = await this.prisma.video.findMany({
      where: {
        deletedAt: null,
        status: 'READY',
        accessLevel: {
          in: ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'],
        },
        ...(context.ownerId ? { userId: context.ownerId } : {}),
        ...(searchTerm
          ? {
              OR: [
                { title: { contains: searchTerm, mode: 'insensitive' } },
                { originalTitle: { contains: searchTerm, mode: 'insensitive' } },
                { description: { contains: searchTerm, mode: 'insensitive' } },
                { episodeTitle: { contains: searchTerm, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(query.year ? { releaseYear: Number(query.year) } : {}),
        ...(query.imdb_id ? { imdbId: query.imdb_id } : {}),
        ...(query.kinopoisk_id ? { kinopoiskId: query.kinopoisk_id } : {}),
        ...(query.shikimori_id ? { shikimoriId: query.shikimori_id } : {}),
        ...(query.worldart_id ? { worldArtId: query.worldart_id } : {}),
        ...(query.mdl_id ? { mdlId: query.mdl_id } : {}),
        ...(category
          ? {
              categories: {
                some: {
                  category: {
                    slug: category,
                  },
                },
              },
            }
          : {}),
      },
      include: {
        owner: true,
        parentSeries: true,
        episodes: {
          where: {
            deletedAt: null,
            status: 'READY',
          },
          orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { dubbingOrder: 'asc' }, { createdAt: 'asc' }],
        },
        categories: { include: { category: true } },
        posters: true,
        subtitles: true,
        embedSettings: true,
        _count: { select: { views: true } },
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    });

    const filtered = rows
      .map((video) => this.serializeEntity(video))
      .filter((entity) => (types.length ? types.includes(entity.type) : true));

    return {
      ok: true,
      page,
      limit,
      total: filtered.length,
      pages: Math.max(1, Math.ceil(filtered.length / limit)),
      owner: context.owner
        ? {
            id: context.owner.id,
            name: context.owner.name,
            email: context.owner.email,
          }
        : null,
      results: filtered.slice(offset, offset + limit),
    };
  }

  async searchById(query: CompatQuery) {
    const context = await this.resolveViewerContext(query.token);
    if (!context.authorized) {
      await this.logCompatRequest('compat.kodik.search-by-id.denied', context, this.redactQuery(query));
      return this.accessDenied();
    }

    await this.logCompatRequest('compat.kodik.search-by-id', context, this.redactQuery(query));

    const lookup = query.id ?? query.slug ?? query.kinopoisk_id ?? query.imdb_id ?? query.shikimori_id ?? query.worldart_id ?? query.mdl_id;
    if (!lookup?.trim()) {
      throw new NotFoundException('Не передан идентификатор для поиска');
    }

    if (query.kinopoisk_id || query.imdb_id || query.shikimori_id || query.worldart_id || query.mdl_id) {
      const searchResult = await this.search({
        token: query.token,
        kinopoisk_id: query.kinopoisk_id,
        imdb_id: query.imdb_id,
        shikimori_id: query.shikimori_id,
        worldart_id: query.worldart_id,
        mdl_id: query.mdl_id,
        limit: 1,
        page: 1,
      });

      if (!this.isListResponse(searchResult)) {
        return searchResult;
      }

      const item = searchResult.results[0];
      if (!item) {
        throw new NotFoundException('Материал не найден');
      }

      return {
        ok: true,
        result: item,
      };
    }

    return this.details(lookup, query.token);
  }

  async details(publicIdOrSlug: string, token?: string) {
    const context = await this.resolveViewerContext(token);
    if (!context.authorized) {
      await this.logCompatRequest('compat.kodik.details.denied', context, { id: publicIdOrSlug });
      return this.accessDenied();
    }

    await this.logCompatRequest('compat.kodik.details', context, { id: publicIdOrSlug });

    const video = await this.prisma.video.findFirst({
      where: {
        OR: [{ publicId: publicIdOrSlug }, { slug: publicIdOrSlug }],
        deletedAt: null,
        status: 'READY',
        accessLevel: {
          in: ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'],
        },
        ...(context.ownerId ? { userId: context.ownerId } : {}),
      },
      include: {
        owner: true,
        parentSeries: true,
        episodes: {
          where: {
            deletedAt: null,
            status: 'READY',
          },
          orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { dubbingOrder: 'asc' }, { createdAt: 'asc' }],
        },
        categories: { include: { category: true } },
        posters: true,
        subtitles: true,
        embedSettings: true,
        _count: { select: { views: true } },
      },
    });

    if (!video) {
      throw new NotFoundException('Материал не найден');
    }

    return {
      ok: true,
      result: this.serializeEntity(video, true),
    };
  }

  async players(publicIdOrSlug: string, token?: string, site?: string) {
    const details = await this.details(publicIdOrSlug, token);
    if (!this.isDetailsResponse(details)) {
      return details;
    }
    const item = details.result;
    const playerBase = this.getPlayerBaseUrl();
    const apiBase = this.getApiBaseUrl();
    const siteSuffix = site ? `?site=${encodeURIComponent(site)}` : '';

    return {
      ok: true,
      result: {
        id: item.id,
        title: item.title,
        type: item.type,
        link: `${playerBase}/embed/${item.id}${siteSuffix}`,
        iframe: `<iframe src="${playerBase}/embed/${item.id}${siteSuffix}" width="960" height="540" frameborder="0" allowfullscreen></iframe>`,
        player_api: `${apiBase}/player/${item.id}${siteSuffix}`,
        material_data: item.material_data,
        seasons: item.seasons ?? [],
        translations: item.translations ?? [],
      },
    };
  }

  async player(publicIdOrSlug: string, token?: string, site?: string) {
    const response = await this.players(publicIdOrSlug, token, site);
    if (!('result' in response)) {
      return response;
    }
    return {
      ok: true,
      player: response.result ?? null,
    };
  }

  async translations(publicIdOrSlug: string, token?: string) {
    const details = await this.details(publicIdOrSlug, token);
    if (!this.isDetailsResponse(details)) {
      return details;
    }
    const item = details.result;

    return {
      ok: true,
      total: item.translations?.length ?? 0,
      results: item.translations ?? [],
    };
  }

  async episodes(publicIdOrSlug: string, token?: string) {
    const details = await this.details(publicIdOrSlug, token);
    if (!this.isDetailsResponse(details)) {
      return details;
    }
    const item = details.result;

    return {
      ok: true,
      id: item.id,
      title: item.title,
      type: item.type,
      seasons: item.seasons ?? [],
    };
  }

  async updates(query: CompatQuery) {
    const context = await this.resolveViewerContext(query.token);
    if (!context.authorized) {
      await this.logCompatRequest('compat.kodik.updates.denied', context, this.redactQuery(query));
      return this.accessDenied();
    }

    await this.logCompatRequest('compat.kodik.updates', context, this.redactQuery(query));

    const limit = this.normalizeLimit(query.limit ?? query.per_page ?? 24);
    const page = Math.max(1, Number(query.page ?? 1));
    const offset = (page - 1) * limit;
    const types = this.normalizeTypes(query.type ?? query.types);

    const rows = await this.prisma.video.findMany({
      where: {
        deletedAt: null,
        status: 'READY',
        accessLevel: {
          in: ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'],
        },
        ...(context.ownerId ? { userId: context.ownerId } : {}),
      },
      include: {
        owner: true,
        parentSeries: true,
        episodes: {
          where: {
            deletedAt: null,
            status: 'READY',
          },
          orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { dubbingOrder: 'asc' }, { createdAt: 'asc' }],
        },
        categories: { include: { category: true } },
        posters: true,
        subtitles: true,
        embedSettings: true,
        _count: { select: { views: true } },
      },
      orderBy: [{ updatedAt: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      take: Math.min(200, offset + limit),
    });

    const filtered = rows
      .map((video) => this.serializeEntity(video))
      .filter((entity) => (types.length ? types.includes(entity.type) : true));

    return {
      ok: true,
      page,
      limit,
      total: filtered.length,
      pages: Math.max(1, Math.ceil(filtered.length / limit)),
      results: filtered.slice(offset, offset + limit),
    };
  }

  private async resolveViewerContext(token?: string): Promise<ViewerContext> {
    if (!token?.trim()) {
      return { authorized: false, ownerId: undefined, owner: null };
    }

    const keyHash = createHash('sha256').update(token.trim()).digest('hex');
    const apiKey = await this.prisma.apiKey.findFirst({
      where: {
        keyHash,
      },
      include: {
        user: true,
      },
    });

    if (!apiKey?.user || apiKey.user.deletedAt) {
      return { authorized: false, ownerId: undefined, owner: null };
    }

    return {
      authorized: true,
      ownerId: apiKey.user.id,
      owner: {
        id: apiKey.user.id,
        name: apiKey.user.name,
        email: apiKey.user.email,
      },
    };
  }

  private accessDenied(): CompatDeniedResponse {
    return {
      ok: false,
      error: 'access_denied',
      message: 'API token required or invalid.',
    };
  }

  private isListResponse(payload: unknown): payload is { results: any[] } {
    return typeof payload === 'object' && payload !== null && 'results' in payload && Array.isArray((payload as { results?: unknown }).results);
  }

  private isDetailsResponse(payload: unknown): payload is { result: any } {
    return typeof payload === 'object' && payload !== null && 'result' in payload;
  }

  private redactQuery(query: CompatQuery) {
    const { token: _token, ...rest } = query;
    return rest;
  }

  private async logCompatRequest(action: string, context: ViewerContext, metadata: Record<string, unknown>) {
    await this.auditService.log({
      action,
      entityType: 'CompatApi',
      entityId: context.ownerId,
      metadata: {
        ownerId: context.ownerId ?? null,
        ownerEmail: context.owner?.email ?? null,
        ...metadata,
      },
    });
  }

  private normalizeLimit(limit?: number) {
    const normalized = Number(limit ?? 24);
    if (!Number.isFinite(normalized)) {
      return 24;
    }

    return Math.min(100, Math.max(1, Math.trunc(normalized)));
  }

  private normalizeTypes(raw?: string) {
    if (!raw?.trim()) {
      return [];
    }

    return raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
      .map((item) => {
        if (item === 'serial' || item === 'series') return 'serial';
        if (item === 'anime-serial' || item === 'anime_series') return 'anime-serial';
        if (item === 'anime-film' || item === 'anime_movie') return 'anime-film';
        if (item === 'movie' || item === 'film') return 'movie';
        return item;
      });
  }

  private serializeEntity(video: any, withEpisodes = false) {
    const categories = (video.categories ?? []).map((entry: any) => ({
      id: entry.category.id,
      title: entry.category.name,
      slug: entry.category.slug,
    }));
    const type = this.detectType(video, categories);
    const materialData = this.buildMaterialData(video, categories, type);
    const poster =
      video.posters?.find((poster: any) => poster.isPrimary)?.objectKey ??
      video.posters?.[0]?.objectKey ??
      null;
    const apiBase = this.getApiBaseUrl();
    const webBase = this.getWebBaseUrl();
    const mediaBase = this.getMediaBaseUrl();
    const playerBase = this.getPlayerBaseUrl();
    const posterUrl = poster ? `${mediaBase}/player-assets/${video.publicId}/poster` : null;

    return {
      id: video.publicId,
      title: video.title,
      title_orig: video.originalTitle,
      slug: video.slug,
      type,
      year: video.releaseYear,
      description: video.description,
      link: `${webBase}/videos/${video.slug}`,
      player_link: `${apiBase}/player/${video.publicId}`,
      iframe_link: `${playerBase}/embed/${video.publicId}`,
      screenshot: posterUrl,
      poster: posterUrl,
      views: video._count?.views ?? 0,
      owner: video.owner
        ? {
            id: video.owner.id,
            name: video.owner.name,
            email: video.owner.email,
          }
        : null,
      material_data: materialData,
      translations: this.buildTranslations(video),
      seasons: withEpisodes ? this.buildSeasons(video) : undefined,
    };
  }

  private buildMaterialData(video: any, categories: Array<{ slug: string; title: string }>, type: string) {
    const countries = Array.isArray(video.countriesJson) ? video.countriesJson : [];
    const genres = Array.isArray(video.genresJson) ? video.genresJson : [];
    const actors = Array.isArray(video.actorsJson) ? video.actorsJson : [];
    const directors = Array.isArray(video.directorsJson) ? video.directorsJson : [];
    const writers = Array.isArray(video.writersJson) ? video.writersJson : [];
    const studios = Array.isArray(video.studiosJson) ? video.studiosJson : [];
    const producers = Array.isArray(video.producersJson) ? video.producersJson : [];
    const operators = Array.isArray(video.operatorsJson) ? video.operatorsJson : [];
    const composers = Array.isArray(video.composersJson) ? video.composersJson : [];
    const artists = Array.isArray(video.artistsJson) ? video.artistsJson : [];
    const editors = Array.isArray(video.editorsJson) ? video.editorsJson : [];
    const lastEpisode = this.findLastEpisode(video);

    return {
      id: video.publicId,
      title: video.title,
      title_orig: video.originalTitle,
      description: video.description,
      year: video.releaseYear,
      release_start: video.releaseStartText,
      type,
      content_type: video.contentType,
      status: video.productionStatus ?? video.status,
      age_rating: video.ageRating,
      age_restriction: video.ageRestriction,
      countries,
      genres,
      actors,
      directors,
      writers,
      studios,
      producers,
      operators,
      composers,
      artists,
      editors,
      categories,
      kinopoisk_id: video.kinopoiskId,
      imdb_id: video.imdbId,
      shikimori_id: video.shikimoriId,
      worldart_id: video.worldArtId,
      mdl_id: video.mdlId,
      views: video._count?.views ?? 0,
      has_episodes: Boolean(video.isSeriesContainer || video.parentSeriesId),
      last_season: lastEpisode?.seasonNumber ?? null,
      last_episode: lastEpisode?.episodeNumber ?? null,
    };
  }

  private buildTranslations(video: any) {
    const episodes = video.isSeriesContainer ? video.episodes ?? [] : video.parentSeriesId ? [video] : [video];
    const map = new Map<string, { id: string; title: string; count: number }>();

    for (const episode of episodes) {
      const label = episode.dubbingLabel?.trim() || 'Оригинал';
      const key = label.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          title: label,
          count: 0,
        });
      }
      map.get(key)!.count += 1;
    }

    return Array.from(map.values()).sort((left, right) => left.title.localeCompare(right.title, 'ru'));
  }

  private buildSeasons(video: any) {
    if (!video.isSeriesContainer) {
      if (video.parentSeriesId) {
        return [
          {
            season: video.seasonNumber ?? 1,
            episodes: [
              {
                episode: video.episodeNumber ?? 1,
                title: video.episodeTitle || video.title,
                translations: [
                  {
                    id: (video.dubbingLabel?.trim() || 'Оригинал').toLowerCase(),
                    title: video.dubbingLabel?.trim() || 'Оригинал',
                    public_id: video.publicId,
                  },
                ],
              },
            ],
          },
        ];
      }

      return [];
    }

    const seasonsMap = new Map<number, Map<number, { episode: number; title: string; translations: Array<{ id: string; title: string; public_id: string }> }>>();
    for (const episode of video.episodes ?? []) {
      const seasonNumber = episode.seasonNumber ?? 1;
      const episodeNumber = episode.episodeNumber ?? 1;
      if (!seasonsMap.has(seasonNumber)) {
        seasonsMap.set(seasonNumber, new Map());
      }
      const season = seasonsMap.get(seasonNumber)!;
      if (!season.has(episodeNumber)) {
        season.set(episodeNumber, {
          episode: episodeNumber,
          title: episode.episodeTitle || episode.title,
          translations: [],
        });
      }
      season.get(episodeNumber)!.translations.push({
        id: (episode.dubbingLabel?.trim() || 'Оригинал').toLowerCase(),
        title: episode.dubbingLabel?.trim() || 'Оригинал',
        public_id: episode.publicId,
      });
    }

    return Array.from(seasonsMap.entries())
      .sort((left, right) => left[0] - right[0])
      .map(([season, episodes]) => ({
        season,
        episodes: Array.from(episodes.values()).sort((left, right) => left.episode - right.episode),
      }));
  }

  private findLastEpisode(video: any) {
    if (!video.isSeriesContainer || !Array.isArray(video.episodes) || !video.episodes.length) {
      return null;
    }

    return [...video.episodes].sort((left, right) => {
      const seasonDelta = (right.seasonNumber ?? 0) - (left.seasonNumber ?? 0);
      if (seasonDelta !== 0) {
        return seasonDelta;
      }

      return (right.episodeNumber ?? 0) - (left.episodeNumber ?? 0);
    })[0];
  }

  private detectType(video: any, categories: Array<{ slug: string; title: string }>) {
    const slugs = new Set(categories.map((category) => category.slug));

    if (slugs.has('anime-series')) return 'anime-serial';
    if (slugs.has('anime-movies')) return 'anime-film';
    if (slugs.has('anime') && video.isSeriesContainer) return 'anime-serial';
    if (slugs.has('anime')) return 'anime-film';
    if (video.isSeriesContainer || video.parentSeriesId || slugs.has('series')) return 'serial';
    return 'movie';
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
}
