import { BadRequestException, Injectable } from '@nestjs/common';
import { ResolveVideoMetadataDto } from './dto';
import { SettingsService } from './settings.service';

type MetadataProviderName = 'KINOPOISK' | 'SHIKIMORI' | 'IMDB' | 'WORLDART' | 'MDL';

type ProviderHealthStatus = 'ready' | 'missing_config' | 'unstable';

export type NormalizedVideoMetadata = {
  title?: string;
  originalTitle?: string;
  description?: string;
  posterUrl?: string;
  releaseYear?: number;
  releaseStartText?: string;
  contentType?: string;
  expectedEpisodeCount?: number;
  productionStatus?: string;
  ageRating?: string;
  ageRestriction?: string;
  countries?: string[];
  genres?: string[];
  actors?: string[];
  directors?: string[];
  writers?: string[];
  studios?: string[];
  producers?: string[];
  operators?: string[];
  composers?: string[];
  artists?: string[];
  editors?: string[];
  kinopoiskId?: string;
  imdbId?: string;
  shikimoriId?: string;
  worldArtId?: string;
  mdlId?: string;
  metadataSource: string;
};

export type MetadataProviderStatus = {
  key: MetadataProviderName;
  label: string;
  status: ProviderHealthStatus;
  configured: boolean;
  note: string;
};

@Injectable()
export class VideoMetadataService {
  constructor(private readonly settingsService: SettingsService) {}

  async getProviderStatuses(): Promise<MetadataProviderStatus[]> {
    const [kinopoiskApiKey, omdbApiKey, worldArtUrlTemplate, mdlApiKey, shikimoriApiUrl] = await Promise.all([
      this.getRuntimeConfig('kinopoiskApiKey', process.env.KINOPOISK_API_KEY ?? ''),
      this.getRuntimeConfig('omdbApiKey', process.env.OMDB_API_KEY ?? ''),
      this.getRuntimeConfig('worldArtUrlTemplate', process.env.WORLDART_URL_TEMPLATE ?? ''),
      this.getRuntimeConfig('mdlApiKey', process.env.MDL_API_KEY ?? ''),
      this.getRuntimeConfig('shikimoriApiUrl', process.env.SHIKIMORI_API_URL ?? 'https://shikimori.one/api'),
    ]);

    return [
      {
        key: 'KINOPOISK',
        label: 'KinoPoisk',
        status: kinopoiskApiKey ? 'ready' : 'missing_config',
        configured: Boolean(kinopoiskApiKey),
        note: kinopoiskApiKey
          ? 'API-ключ задан, поиск по ID и названию доступен.'
          : 'Нужен KINOPOISK_API_KEY.',
      },
      {
        key: 'SHIKIMORI',
        label: 'Shikimori',
        status: 'ready',
        configured: true,
        note: `Публичный API доступен без ключа. Сейчас используется ${shikimoriApiUrl}.`,
      },
      {
        key: 'IMDB',
        label: 'IMDb / OMDb',
        status: omdbApiKey ? 'ready' : 'missing_config',
        configured: Boolean(omdbApiKey),
        note: omdbApiKey
          ? 'OMDb API-ключ задан, поиск по ID и названию доступен.'
          : 'Нужен OMDB_API_KEY.',
      },
      {
        key: 'WORLDART',
        label: 'WorldArt',
        status: worldArtUrlTemplate ? 'unstable' : 'missing_config',
        configured: Boolean(worldArtUrlTemplate),
        note: worldArtUrlTemplate
          ? 'HTML-парсинг включён как best-effort fallback. Источник может сбоить из-за сертификата или структуры страницы.'
          : 'Нужен WORLDART_URL_TEMPLATE.',
      },
      {
        key: 'MDL',
        label: 'MyDramaList',
        status: mdlApiKey ? 'ready' : 'missing_config',
        configured: Boolean(mdlApiKey),
        note: mdlApiKey
          ? 'MDL API-ключ задан.'
          : 'Нужен MDL_API_KEY.',
      },
    ];
  }

  private getRuntimeConfig(key: string, fallback: string): Promise<string> {
    return this.settingsService.getPlatformValue<string>(key, fallback);
  }

  async resolve(dto: ResolveVideoMetadataDto): Promise<NormalizedVideoMetadata> {
    const providers = this.buildProviderPriority(dto);
    let lastError: string | null = null;
    let merged: NormalizedVideoMetadata | null = null;
    let primaryProvider: MetadataProviderName | null = null;

    for (const provider of providers) {
      try {
        const resolved = await this.resolveFromProvider(provider, this.buildResolveSeed(dto, merged));
        if (!resolved) {
          continue;
        }

        merged = merged ? this.mergeMetadata(merged, resolved) : resolved;
        if (!primaryProvider) {
          primaryProvider = provider;
        }
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'Metadata provider request failed';
      }
    }

    if (!merged || !primaryProvider) {
      throw new BadRequestException(lastError ?? 'Не удалось получить метаданные. Укажи внешний ID или название и настрой API-ключи провайдеров.');
    }

    return this.finalizeMergedMetadata(merged, dto, primaryProvider);
  }

  normalizeForStorage(metadata: Partial<NormalizedVideoMetadata>): Partial<NormalizedVideoMetadata> {
    const normalized = this.cleanMetadata({
      ...metadata,
      metadataSource: metadata.metadataSource ?? 'normalized',
    });

    return normalized;
  }

  private buildProviderPriority(dto: ResolveVideoMetadataDto): MetadataProviderName[] {
    const preferred = dto.preferProvider?.trim().toUpperCase() as MetadataProviderName | undefined;
    const ordered = this.isAnimeRequest(dto)
      ? (['SHIKIMORI', 'KINOPOISK', 'IMDB', 'MDL', 'WORLDART'] as MetadataProviderName[])
      : (['KINOPOISK', 'IMDB', 'SHIKIMORI', 'MDL', 'WORLDART'] as MetadataProviderName[]);
    if (!preferred || !ordered.includes(preferred)) {
      return ordered;
    }

    return [preferred, ...ordered.filter((item) => item !== preferred)];
  }

  private async resolveFromProvider(
    provider: MetadataProviderName,
    dto: ResolveVideoMetadataDto,
  ): Promise<NormalizedVideoMetadata | null> {
    switch (provider) {
      case 'KINOPOISK':
        if (dto.kinopoiskId) {
          return this.resolveKinopoisk(dto.kinopoiskId, dto);
        }
        if (dto.titleQuery) {
          return this.resolveKinopoiskByTitle(dto.titleQuery, dto);
        }
        return null;
      case 'SHIKIMORI':
        if (dto.shikimoriId) {
          return this.resolveShikimori(dto.shikimoriId, dto);
        }
        if (dto.titleQuery) {
          return this.resolveShikimoriByTitle(dto.titleQuery, dto);
        }
        return null;
      case 'IMDB':
        if (dto.imdbId) {
          return this.resolveImdb(dto.imdbId, dto);
        }
        if (dto.titleQuery) {
          return this.resolveImdbByTitle(dto.titleQuery, dto);
        }
        return null;
      case 'WORLDART':
        if (dto.worldArtId) {
          return this.resolveWorldArt(dto.worldArtId, dto);
        }
        return null;
      case 'MDL':
        if (dto.mdlId) {
          return this.resolveMdl(dto.mdlId, dto);
        }
        return null;
      default:
        return null;
    }
  }

  private async resolveKinopoisk(id: string, dto: ResolveVideoMetadataDto): Promise<NormalizedVideoMetadata> {
    const apiKey = await this.getRuntimeConfig('kinopoiskApiKey', process.env.KINOPOISK_API_KEY ?? '');
    if (!apiKey) {
      throw new Error('KINOPOISK_API_KEY не задан');
    }

    const baseUrl = (
      await this.getRuntimeConfig('kinopoiskApiUrl', process.env.KINOPOISK_API_URL ?? 'https://api.kinopoisk.dev/v1.4/movie')
    ).replace(/\/+$/, '');
    const response = await this.fetchJson<any>(`${baseUrl}/${encodeURIComponent(id)}`, {
      'X-API-KEY': apiKey,
    });

    const persons = Array.isArray(response?.persons) ? response.persons : [];
    const actors = persons
      .filter((person: any) => ['actor', 'актеры', 'actors'].includes(String(person?.profession ?? '').toLowerCase()))
      .map((person: any) => this.extractDisplayName(person))
      .filter(Boolean);
    const directors = persons
      .filter((person: any) => ['director', 'режиссеры', 'directors'].includes(String(person?.profession ?? '').toLowerCase()))
      .map((person: any) => this.extractDisplayName(person))
      .filter(Boolean);
    const writers = persons
      .filter((person: any) => ['writer', 'сценаристы', 'writers'].includes(String(person?.profession ?? '').toLowerCase()))
      .map((person: any) => this.extractDisplayName(person))
      .filter(Boolean);
    const producers = this.extractPeopleByProfession(persons, ['producer', 'продюсеры', 'producer_ru', 'producers']);
    const operators = this.extractPeopleByProfession(persons, ['operator', 'операторы', 'cinematographer', 'director of photography']);
    const composers = this.extractPeopleByProfession(persons, ['composer', 'композиторы', 'music']);
    const artists = this.extractPeopleByProfession(persons, ['designer', 'design', 'art director', 'художники', 'production designer']);
    const editors = this.extractPeopleByProfession(persons, ['editor', 'монтажеры', 'монтаж', 'editing']);
    const resolvedType = this.normalizeContentType(response?.type, {
      isAnime: this.hasAnimeGenre(response?.genres),
    });
    const ageRatingCode = this.normalizeAgeRatingCode(response?.ratingMpaa ?? response?.ratingAgeLimits);
    const ageRestriction = this.normalizeAgeRestriction(response?.ageRating ?? response?.ratingAgeLimits ?? ageRatingCode);

    return this.cleanMetadata({
      title: response?.name ?? response?.alternativeName,
      originalTitle: response?.alternativeName ?? response?.enName,
      description: response?.description ?? response?.shortDescription,
      posterUrl: response?.poster?.url ?? response?.poster?.previewUrl,
      releaseYear: this.asNumber(response?.year),
      releaseStartText: this.normalizeReleaseStartText(
        response?.premiere?.world ?? response?.premiere?.russia ?? response?.releaseYears?.[0]?.start,
      ),
      contentType: resolvedType,
      expectedEpisodeCount: this.resolveExpectedEpisodeCount(response),
      productionStatus: this.normalizeProductionStatus(response?.status ?? response?.type),
      ageRating: ageRatingCode,
      ageRestriction,
      countries: this.extractNamedList(response?.countries),
      genres: this.extractNamedList(response?.genres),
      actors,
      directors,
      writers,
      studios: this.extractNamedList(response?.productionCompanies),
      producers,
      operators,
      composers,
      artists,
      editors,
      kinopoiskId: id,
      imdbId: response?.externalId?.imdb ?? dto.imdbId,
      shikimoriId: dto.shikimoriId,
      worldArtId: dto.worldArtId,
      mdlId: dto.mdlId,
      metadataSource: 'kinopoisk',
    });
  }

  private async resolveKinopoiskByTitle(titleQuery: string, dto: ResolveVideoMetadataDto) {
    const apiKey = await this.getRuntimeConfig('kinopoiskApiKey', process.env.KINOPOISK_API_KEY ?? '');
    if (!apiKey) {
      throw new Error('KINOPOISK_API_KEY не задан');
    }

    const baseUrl = (
      await this.getRuntimeConfig('kinopoiskApiUrl', process.env.KINOPOISK_API_URL ?? 'https://api.kinopoisk.dev/v1.4/movie')
    ).replace(/\/+$/, '');
    const searchUrl = `${baseUrl}/search?page=1&limit=1&query=${encodeURIComponent(titleQuery)}`;
    const response = await this.fetchJson<any>(searchUrl, {
      'X-API-KEY': apiKey,
    });
    const first = Array.isArray(response?.docs) ? response.docs[0] : null;
    const id = first?.id?.toString();
    if (!id) {
      throw new Error('По названию ничего не найдено в KinoPoisk');
    }

    return this.resolveKinopoisk(id, { ...dto, kinopoiskId: id });
  }

  private async resolveShikimori(id: string, dto: ResolveVideoMetadataDto): Promise<NormalizedVideoMetadata> {
    const details = await this.fetchShikimoriGraphql<any>(
      `query VideoCdnShikimoriDetails {
        animes(ids: "${id}", limit: 1) {
          id
          name
          russian
          kind
          rating
          status
          episodes
          episodesAired
          airedOn { date year }
          releasedOn { date year }
          poster { originalUrl }
          genres { name russian }
          studios { name }
          externalLinks { kind url }
          description
          descriptionHtml
          personRoles {
            rolesRu
            rolesEn
            person { name russian }
          }
        }
      }`,
    );

    const anime = Array.isArray(details?.animes) ? details.animes[0] : null;
    if (!anime) {
      throw new Error('Материал не найден в Shikimori');
    }

    const roles = Array.isArray(anime?.personRoles) ? anime.personRoles : [];
    const externalLinks = Array.isArray(anime?.externalLinks) ? anime.externalLinks : [];
    const actors = this.extractShikimoriRolePeople(roles, ['voice', 'seiyuu', 'персонажи', 'озвучка']);
    const directors = this.extractShikimoriRolePeople(roles, ['director', 'chief director', 'режиссёр', 'режиссер']);
    const writers = this.extractShikimoriRolePeople(roles, [
      'writer',
      'script',
      'screenplay',
      'series composition',
      'original creator',
      'сценарий',
      'автор оригинала',
    ]);
    const producers = this.extractShikimoriRolePeople(roles, ['producer', 'продюсер']);
    const operators = this.extractShikimoriRolePeople(roles, [
      'cinematography',
      'photography',
      'director of photography',
      'camera',
      'оператор',
    ]);
    const composers = this.extractShikimoriRolePeople(roles, ['composer', 'music', 'композитор', 'музыка']);
    const artists = this.extractShikimoriRolePeople(roles, [
      'art',
      'design',
      'character design',
      'художник',
      'дизайн',
    ]);
    const editors = this.extractShikimoriRolePeople(roles, ['editing', 'editor', 'монтаж']);
    const contentType = this.normalizeContentType(anime?.kind ?? 'anime', { isAnime: true });
    const ageRatingCode = this.normalizeAgeRatingCode(anime?.rating);

    return this.cleanMetadata({
      title: anime?.russian ?? anime?.name,
      originalTitle: anime?.name,
      description: this.stripBbCode(anime?.description ?? anime?.descriptionHtml),
      posterUrl: this.pickFirstUrl(
        [anime?.poster?.originalUrl],
        'https://shikimori.one',
      ),
      releaseYear: this.asNumber(anime?.airedOn?.year ?? anime?.releasedOn?.year),
      releaseStartText: this.normalizeReleaseStartText(anime?.airedOn?.date ?? anime?.releasedOn?.date),
      contentType,
      expectedEpisodeCount: this.asPositiveNumber(anime?.episodes) ?? this.asPositiveNumber(anime?.episodesAired),
      productionStatus: this.normalizeProductionStatus(anime?.status),
      ageRating: ageRatingCode,
      ageRestriction: this.normalizeAgeRestriction(ageRatingCode),
      countries: this.extractNamedList(anime?.origin ?? anime?.countries ?? anime?.productionCountries),
      genres: Array.isArray(anime?.genres) ? anime.genres.map((genre: any) => genre?.russian || genre?.name).filter(Boolean) : [],
      actors,
      directors,
      writers,
      studios: Array.isArray(anime?.studios) ? anime.studios.map((studio: any) => studio?.name).filter(Boolean) : [],
      producers,
      operators,
      composers,
      artists,
      editors,
      kinopoiskId: dto.kinopoiskId ?? this.findExternalId(externalLinks, ['kinopoisk']),
      imdbId: dto.imdbId ?? this.findExternalId(externalLinks, ['imdb']),
      shikimoriId: id,
      worldArtId: dto.worldArtId ?? this.findExternalId(externalLinks, ['world_art', 'worldart']),
      mdlId: dto.mdlId ?? this.findExternalId(externalLinks, ['mydramalist', 'mdl']),
      metadataSource: 'shikimori',
    });
  }

  private async resolveShikimoriByTitle(titleQuery: string, dto: ResolveVideoMetadataDto) {
    const response = await this.fetchShikimoriGraphql<any>(
      `query VideoCdnShikimoriSearch {
        animes(search: ${JSON.stringify(titleQuery)}, limit: 1) {
          id
        }
      }`,
    );
    const first = Array.isArray(response?.animes) ? response.animes[0] : null;
    const id = first?.id?.toString();
    if (!id) {
      throw new Error('По названию ничего не найдено в Shikimori');
    }

    return this.resolveShikimori(id, { ...dto, shikimoriId: id });
  }

  private async fetchShikimoriGraphql<T>(query: string): Promise<T> {
    const apiBase = (
      await this.getRuntimeConfig('shikimoriApiUrl', process.env.SHIKIMORI_API_URL ?? 'https://shikimori.one/api')
    ).replace(/\/+$/, '');
    const origin = apiBase.replace(/\/api$/i, '');
    const endpoint = `${origin}/api/graphql`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      throw new Error(`Shikimori GraphQL request failed: ${response.status} ${response.statusText}`);
    }

    const payload = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
    if (payload.errors?.length) {
      throw new Error(payload.errors.map((item) => item.message).filter(Boolean).join('; ') || 'Shikimori GraphQL error');
    }

    if (!payload.data) {
      throw new Error('Shikimori GraphQL returned empty payload');
    }

    return payload.data;
  }

  private buildResolveSeed(
    dto: ResolveVideoMetadataDto,
    merged?: NormalizedVideoMetadata | null,
  ): ResolveVideoMetadataDto {
    return {
      ...dto,
      titleQuery: dto.titleQuery ?? merged?.originalTitle ?? merged?.title,
      kinopoiskId: dto.kinopoiskId ?? merged?.kinopoiskId,
      imdbId: dto.imdbId ?? merged?.imdbId,
      shikimoriId: dto.shikimoriId ?? merged?.shikimoriId,
      worldArtId: dto.worldArtId ?? merged?.worldArtId,
      mdlId: dto.mdlId ?? merged?.mdlId,
      contentType: dto.contentType ?? merged?.contentType,
      productionStatus: dto.productionStatus ?? merged?.productionStatus,
      ageRating: dto.ageRating ?? merged?.ageRating,
      ageRestriction: dto.ageRestriction ?? merged?.ageRestriction,
    };
  }

  private finalizeMergedMetadata(
    metadata: NormalizedVideoMetadata,
    dto: ResolveVideoMetadataDto,
    sourceProvider: MetadataProviderName,
  ): NormalizedVideoMetadata {
    const finalized = this.cleanMetadata({
      ...metadata,
      kinopoiskId: metadata.kinopoiskId ?? dto.kinopoiskId,
      imdbId: metadata.imdbId ?? dto.imdbId,
      shikimoriId: metadata.shikimoriId ?? dto.shikimoriId,
      worldArtId: metadata.worldArtId ?? dto.worldArtId,
      mdlId: metadata.mdlId ?? dto.mdlId,
      contentType: metadata.contentType ?? dto.contentType,
      expectedEpisodeCount: metadata.expectedEpisodeCount,
      productionStatus: metadata.productionStatus ?? dto.productionStatus,
      ageRating: metadata.ageRating ?? dto.ageRating,
      ageRestriction: metadata.ageRestriction ?? dto.ageRestriction,
      metadataSource: sourceProvider.toLowerCase(),
    });

    if (!finalized.countries?.length && this.isAnimeMetadata(finalized)) {
      finalized.countries = undefined;
    }

    return finalized;
  }

  private mergeMetadata(primary: NormalizedVideoMetadata, supplement: NormalizedVideoMetadata): NormalizedVideoMetadata {
    return this.cleanMetadata({
      ...primary,
      title: primary.title ?? supplement.title,
      originalTitle: primary.originalTitle ?? supplement.originalTitle,
      description: primary.description ?? supplement.description,
      posterUrl: primary.posterUrl ?? supplement.posterUrl,
      releaseYear: primary.releaseYear ?? supplement.releaseYear,
      releaseStartText: primary.releaseStartText ?? supplement.releaseStartText,
      contentType: primary.contentType ?? supplement.contentType,
      expectedEpisodeCount: primary.expectedEpisodeCount ?? supplement.expectedEpisodeCount,
      productionStatus: primary.productionStatus ?? supplement.productionStatus,
      ageRating: primary.ageRating ?? supplement.ageRating,
      ageRestriction: primary.ageRestriction ?? supplement.ageRestriction,
      countries: [...(primary.countries ?? []), ...(supplement.countries ?? [])],
      genres: [...(primary.genres ?? []), ...(supplement.genres ?? [])],
      actors: [...(primary.actors ?? []), ...(supplement.actors ?? [])],
      directors: [...(primary.directors ?? []), ...(supplement.directors ?? [])],
      writers: [...(primary.writers ?? []), ...(supplement.writers ?? [])],
      studios: [...(primary.studios ?? []), ...(supplement.studios ?? [])],
      producers: [...(primary.producers ?? []), ...(supplement.producers ?? [])],
      operators: [...(primary.operators ?? []), ...(supplement.operators ?? [])],
      composers: [...(primary.composers ?? []), ...(supplement.composers ?? [])],
      artists: [...(primary.artists ?? []), ...(supplement.artists ?? [])],
      editors: [...(primary.editors ?? []), ...(supplement.editors ?? [])],
      kinopoiskId: primary.kinopoiskId ?? supplement.kinopoiskId,
      imdbId: primary.imdbId ?? supplement.imdbId,
      shikimoriId: primary.shikimoriId ?? supplement.shikimoriId,
      worldArtId: primary.worldArtId ?? supplement.worldArtId,
      mdlId: primary.mdlId ?? supplement.mdlId,
      metadataSource: primary.metadataSource,
    });
  }

  private async resolveImdb(id: string, dto: ResolveVideoMetadataDto): Promise<NormalizedVideoMetadata> {
    const omdbKey = await this.getRuntimeConfig('omdbApiKey', process.env.OMDB_API_KEY ?? '');
    if (!omdbKey) {
      throw new Error('OMDB_API_KEY не задан');
    }

    const baseUrl = (
      await this.getRuntimeConfig('omdbApiUrl', process.env.OMDB_API_URL ?? 'https://www.omdbapi.com/')
    ).replace(/\/+$/, '');
    const details = await this.fetchJson<any>(`${baseUrl}/?apikey=${encodeURIComponent(omdbKey)}&plot=full&i=${encodeURIComponent(id)}`);

    if (details?.Response === 'False') {
      throw new Error(details?.Error ?? 'IMDb metadata not found');
    }

    return this.cleanMetadata({
      title: details?.Title,
      originalTitle: details?.Title,
      description: details?.Plot,
      posterUrl: details?.Poster && details.Poster !== 'N/A' ? details.Poster : undefined,
      releaseYear: this.asNumber(String(details?.Year ?? '').slice(0, 4)),
      releaseStartText: this.normalizeReleaseStartText(details?.Released),
      contentType: this.normalizeContentType(details?.Type),
      expectedEpisodeCount: this.asPositiveNumber(details?.Episodes),
      productionStatus: this.normalizeProductionStatus(details?.Type),
      ageRating: this.normalizeAgeRatingCode(details?.Rated),
      ageRestriction: this.normalizeAgeRestriction(details?.Rated),
      countries: this.splitCsv(details?.Country),
      genres: this.splitCsv(details?.Genre),
      actors: this.splitCsv(details?.Actors),
      directors: this.splitCsv(details?.Director),
      writers: this.splitCsv(details?.Writer),
      studios: this.splitCsv(details?.Production),
      kinopoiskId: dto.kinopoiskId,
      imdbId: id,
      shikimoriId: dto.shikimoriId,
      worldArtId: dto.worldArtId,
      mdlId: dto.mdlId,
      metadataSource: 'imdb',
    });
  }

  private async resolveImdbByTitle(titleQuery: string, dto: ResolveVideoMetadataDto) {
    const omdbKey = await this.getRuntimeConfig('omdbApiKey', process.env.OMDB_API_KEY ?? '');
    if (!omdbKey) {
      throw new Error('OMDB_API_KEY не задан');
    }

    const baseUrl = (
      await this.getRuntimeConfig('omdbApiUrl', process.env.OMDB_API_URL ?? 'https://www.omdbapi.com/')
    ).replace(/\/+$/, '');
    const details = await this.fetchJson<any>(`${baseUrl}/?apikey=${encodeURIComponent(omdbKey)}&plot=full&t=${encodeURIComponent(titleQuery)}`);
    if (details?.Response === 'False' || !details?.imdbID) {
      throw new Error(details?.Error ?? 'По названию ничего не найдено в IMDb');
    }

    return this.resolveImdb(details.imdbID, { ...dto, imdbId: details.imdbID });
  }

  private async resolveWorldArt(id: string, dto: ResolveVideoMetadataDto): Promise<NormalizedVideoMetadata> {
    const template = await this.getRuntimeConfig('worldArtUrlTemplate', process.env.WORLDART_URL_TEMPLATE ?? '');
    if (!template) {
      throw new Error('WORLDART_URL_TEMPLATE не задан');
    }

    const html = await this.fetchBestEffortWorldArtText(template.replace('{id}', encodeURIComponent(id)));
    const ldJson = this.extractJsonLd(html);
    const pageTitle = this.extractMetaContent(html, 'og:title') ?? this.extractTitle(html);
    const description = this.extractMetaContent(html, 'og:description') ?? this.extractMetaContent(html, 'description');

    return this.cleanMetadata({
      title: ldJson?.name ?? pageTitle,
      originalTitle: ldJson?.alternateName ?? pageTitle,
      description: ldJson?.description ?? description,
      posterUrl: this.pickFirstUrl(
        [this.extractMetaContent(html, 'og:image'), this.extractMetaContent(html, 'twitter:image')],
        'https://www.world-art.ru',
      ),
      releaseYear: this.asNumber(ldJson?.datePublished?.slice?.(0, 4)),
      releaseStartText: this.normalizeReleaseStartText(ldJson?.datePublished),
      contentType: this.normalizeContentType(ldJson?.['@type']),
      expectedEpisodeCount: this.asPositiveNumber(ldJson?.numberOfEpisodes),
      genres: this.asArrayOfStrings(ldJson?.genre),
      actors: this.extractPersonNames(ldJson?.actor),
      directors: this.extractPersonNames(ldJson?.director),
      worldArtId: id,
      kinopoiskId: dto.kinopoiskId,
      imdbId: dto.imdbId,
      shikimoriId: dto.shikimoriId,
      mdlId: dto.mdlId,
      metadataSource: 'worldart',
    });
  }

  private async resolveMdl(id: string, dto: ResolveVideoMetadataDto): Promise<NormalizedVideoMetadata> {
    const apiKey = await this.getRuntimeConfig('mdlApiKey', process.env.MDL_API_KEY ?? '');
    if (!apiKey) {
      throw new Error('MDL_API_KEY не задан');
    }

    const baseUrl = (
      await this.getRuntimeConfig('mdlApiUrl', process.env.MDL_API_URL ?? 'https://api.mydramalist.com/v1')
    ).replace(/\/+$/, '');
    const [details, credits] = await Promise.all([
      this.fetchJson<any>(`${baseUrl}/titles/${encodeURIComponent(id)}`, {
        'mdl-api-key': apiKey,
      }),
      this.fetchJson<any>(`${baseUrl}/titles/${encodeURIComponent(id)}/credits`, {
        'mdl-api-key': apiKey,
      }),
    ]);

    return this.cleanMetadata({
      title: details?.title,
      originalTitle: details?.native_title ?? details?.original_title,
      description: details?.synopsis ?? details?.description,
      posterUrl: this.pickFirstUrl(
        [details?.poster, details?.poster_url, details?.image, details?.image_url],
        'https://mydramalist.com',
      ),
      releaseYear: this.asNumber(details?.year ?? details?.release_year),
      expectedEpisodeCount: this.asPositiveNumber(details?.episodes ?? details?.episode_count ?? details?.number_of_episodes),
      releaseStartText: this.normalizeReleaseStartText(details?.aired_on ?? details?.release_date ?? details?.first_aired),
      contentType: this.normalizeContentType(details?.type ?? details?.content_type ?? details?.format),
      productionStatus: this.normalizeProductionStatus(details?.status),
      ageRating: this.normalizeAgeRatingCode(details?.rating),
      ageRestriction: this.normalizeAgeRestriction(details?.rating),
      countries: this.splitCsv(details?.country),
      genres: this.asArrayOfStrings(details?.genres),
      actors: this.extractNamedList(credits?.cast),
      directors: this.extractNamedList(credits?.crew?.directors ?? credits?.directors),
      writers: this.extractNamedList(credits?.crew?.writers ?? credits?.writers),
      producers: this.extractNamedList(credits?.crew?.producers ?? credits?.producers),
      operators: this.extractNamedList(credits?.crew?.cinematography ?? credits?.cinematographers),
      composers: this.extractNamedList(credits?.crew?.composers ?? credits?.composers ?? credits?.music),
      artists: this.extractNamedList(credits?.crew?.art ?? credits?.art_directors ?? credits?.artists),
      editors: this.extractNamedList(credits?.crew?.editors ?? credits?.editing),
      mdlId: id,
      kinopoiskId: dto.kinopoiskId,
      imdbId: dto.imdbId,
      shikimoriId: dto.shikimoriId,
      worldArtId: dto.worldArtId,
      metadataSource: 'mdl',
    });
  }

  private async fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json, text/plain, */*',
        ...(headers ?? {}),
      },
    });

    if (!response.ok) {
      throw new Error(`Metadata request failed: ${response.status} ${response.statusText}`);
    }

    return response.json() as Promise<T>;
  }

  private async fetchText(url: string, headers?: Record<string, string>) {
    const response = await fetch(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'VideoCDN Metadata Bot/1.0',
        ...(headers ?? {}),
      },
    });

    if (!response.ok) {
      throw new Error(`Metadata page request failed: ${response.status} ${response.statusText}`);
    }

    return response.text();
  }

  private async fetchBestEffortWorldArtText(url: string) {
    try {
      return await this.fetchText(url);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'WorldArt request failed';
      throw new Error(`WorldArt сейчас нестабилен: ${message}`);
    }
  }

  private splitCsv(value: string | null | undefined) {
    return String(value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  private extractNamedList(value: unknown): string[] {
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .map((item: any) => this.extractDisplayName(item))
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  private extractPeopleByProfession(persons: any[], professions: string[]) {
    const normalized = professions.map((item) => item.toLowerCase());
    return persons
      .filter((person) => {
        const values = [
          person?.profession,
          person?.enProfession,
          person?.professionText,
          person?.job,
          person?.department,
          ...(Array.isArray(person?.rolesEn) ? person.rolesEn : []),
          ...(Array.isArray(person?.rolesRu) ? person.rolesRu : []),
        ]
          .map((item) => String(item ?? '').toLowerCase())
          .filter(Boolean);

        return normalized.some((item) => values.some((value) => value.includes(item)));
      })
      .map((person) => this.extractDisplayName(person))
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }

  private extractShikimoriRolePeople(roles: any[], tokens: string[]) {
    const normalized = tokens.map((token) => token.toLowerCase());
    return Array.isArray(roles)
      ? roles
          .filter((role) => {
            const values = [
              ...(Array.isArray(role?.rolesEn) ? role.rolesEn : []),
              ...(Array.isArray(role?.rolesRu) ? role.rolesRu : []),
            ]
              .map((item: string) => item.toLowerCase())
              .filter(Boolean);
            return normalized.some((token) => values.some((value) => value.includes(token)));
          })
          .map((role) => this.extractDisplayName(role?.person ?? role))
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
  }

  private asArrayOfStrings(value: unknown) {
    if (Array.isArray(value)) {
      return value
        .map((item) => this.extractDisplayName(item))
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
    }
    if (typeof value === 'string') {
      return this.splitCsv(value);
    }
    return [];
  }

  private extractPersonNames(value: unknown) {
    if (!value) {
      return [];
    }
    const array = Array.isArray(value) ? value : [value];
    return array
      .map((item: any) => this.extractDisplayName(item))
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  private extractDisplayName(value: any): string | undefined {
    if (typeof value === 'string') {
      return value.trim() || undefined;
    }

    if (!value || typeof value !== 'object') {
      return undefined;
    }

    const candidates = [
      value.name,
      value.russian,
      value.ru,
      value.title,
      value.label,
      value.fullName,
      value.originalName,
      value.alternativeName,
      value.alternateName,
      value.enName,
      value.en_name,
      value.native_title,
      value.personName,
      value.country,
      value.genre,
      value.role,
      value.value,
      value.person?.name,
      value.person?.russian,
      value.person?.fullName,
      value.person?.enName,
      value.staff?.name,
      value.staff?.russian,
      value.staff?.fullName,
      value.node?.name,
      value.node?.title,
    ];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }

    return undefined;
  }

  private findExternalId(links: any[], kinds: string[]) {
    const normalizedKinds = kinds.map((item) => item.toLowerCase());
    for (const link of links) {
      const kind = String(link?.kind ?? '').toLowerCase();
      const url = String(link?.url ?? '').trim();
      if (!url) {
        continue;
      }
      if (!normalizedKinds.some((item) => kind.includes(item) || url.toLowerCase().includes(item))) {
        continue;
      }

      if (normalizedKinds.some((item) => item.includes('imdb'))) {
        const match = url.match(/tt\d+/i);
        if (match) {
          return match[0];
        }
      }

      if (normalizedKinds.some((item) => item.includes('kinopoisk'))) {
        const match = url.match(/\/(?:film|series)\/(\d+)/i) ?? url.match(/[?&]id=(\d+)/i);
        if (match?.[1]) {
          return match[1];
        }
      }

      if (normalizedKinds.some((item) => item.includes('world'))) {
        const match = url.match(/[?&]id=(\d+)/i) ?? url.match(/\/(\d+)(?:\/)?$/);
        if (match?.[1]) {
          return match[1];
        }
      }

      if (normalizedKinds.some((item) => item.includes('mydramalist') || item === 'mdl')) {
        const match = url.match(/mydramalist\.com\/(\d+)/i);
        if (match?.[1]) {
          return match[1];
        }
      }
    }

    return undefined;
  }

  private extractJsonLd(html: string): Record<string, any> | null {
    const match = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!match?.[1]) {
      return null;
    }

    try {
      return JSON.parse(this.decodeHtml(match[1].trim()));
    } catch {
      return null;
    }
  }

  private extractMetaContent(html: string, property: string) {
    const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match =
      html.match(new RegExp(`<meta[^>]+property=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i')) ??
      html.match(new RegExp(`<meta[^>]+name=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i'));
    return match?.[1] ? this.decodeHtml(match[1]) : null;
  }

  private extractTitle(html: string) {
    const match = html.match(/<title>([\s\S]*?)<\/title>/i);
    return match?.[1] ? this.decodeHtml(match[1].trim()) : null;
  }

  private decodeHtml(value: string) {
    return value
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ');
  }

  private stripBbCode(value: string | null | undefined) {
    return String(value ?? '')
      .replace(/\[\/?[a-z0-9=_-]+\]/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private asNumber(value: unknown) {
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }

  private asPositiveNumber(value: unknown) {
    const number = this.asNumber(value);
    return number && number > 0 ? number : undefined;
  }

  private resolveExpectedEpisodeCount(response: any) {
    const direct = this.asPositiveNumber(
      response?.episodesCount ??
      response?.episodeCount ??
      response?.totalEpisodes ??
      response?.totalEpisodeCount ??
      response?.numberOfEpisodes,
    );
    if (direct) {
      return direct;
    }

    const seasonsInfo = Array.isArray(response?.seasonsInfo) ? response.seasonsInfo : [];
    const seasonTotal = seasonsInfo.reduce((sum: number, season: any) => {
      const count = this.asPositiveNumber(season?.episodesCount ?? season?.episodeCount ?? season?.episodes);
      return sum + (count ?? 0);
    }, 0);

    return seasonTotal > 0 ? seasonTotal : undefined;
  }

  private hasCyrillic(value: string) {
    return /[а-яё]/i.test(value);
  }

  private normalizeWhitespace(value: string) {
    return value
      .replace(/\t+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private toTitleCase(value: string) {
    return value
      .split(' ')
      .filter(Boolean)
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : part))
      .join(' ');
  }

  private normalizeGenericListValue(value: string) {
    return this.normalizeWhitespace(value);
  }

  private isPlaceholderListValue(value: string) {
    const normalized = this.normalizeWhitespace(value).toLowerCase();
    return [
      'n/a',
      'na',
      'none',
      'unknown',
      'not available',
      'не указано',
      'неизвестно',
      '-',
      '—',
    ].includes(normalized);
  }

  private transliterateCyrillicToLatin(value: string) {
    const digraphMap: Array<[string, string]> = [
      ['дж', 'j'],
      ['дз', 'z'],
      ['кс', 'x'],
    ];
    const map: Record<string, string> = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i',
      к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
      х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
    };

    let normalized = value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const [from, to] of digraphMap) {
      normalized = normalized.replaceAll(from, to);
    }

    return normalized
      .split('')
      .map((char) => map[char] ?? char)
      .join('');
  }

  private buildPersonPhoneticKey(value: string) {
    const latin = this.transliterateCyrillicToLatin(this.normalizeWhitespace(value))
      .toLowerCase()
      .replace(/joseph/g, 'josef')
      .replace(/jozef/g, 'josef')
      .replace(/ryou/g, 'ryo')
      .replace(/ryuu/g, 'ryu')
      .replace(/you/g, 'yo')
      .replace(/yuu/g, 'yu')
      .replace(/ou/g, 'o')
      .replace(/oo/g, 'o')
      .replace(/uu/g, 'u')
      .replace(/syu/g, 'shu')
      .replace(/syo/g, 'sho')
      .replace(/sya/g, 'sha')
      .replace(/tyu/g, 'chu')
      .replace(/tyo/g, 'cho')
      .replace(/tya/g, 'cha')
      .replace(/dzh/g, 'j')
      .replace(/dzu/g, 'zu')
      .replace(/dji/g, 'ji')
      .replace(/dzya/g, 'ja')
      .replace(/dzyu/g, 'ju')
      .replace(/dzyo/g, 'jo')
      .replace(/shi/g, 'si')
      .replace(/chi/g, 'ti')
      .replace(/tsu/g, 'tu')
      .replace(/ji/g, 'zi')
      .replace(/j/g, 'i')
      .replace(/w/g, 'v')
      .replace(/x/g, 'ks')
      .replace(/ph/g, 'f')
      .replace(/z/g, 's')
      .replace(/kh/g, 'h')
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/hh+/g, 'h')
      .replace(/ii+/g, 'i')
      .replace(/tt+/g, 't')
      .replace(/vv+/g, 'v');

    const personTokens = latin
      .split(/[\s-]+/g)
      .map((token) =>
        token
          .replace(/sch/g, 's')
          .replace(/sh/g, 's')
          .replace(/sy/g, 's')
          .replace(/shi/g, 's')
          .replace(/ch/g, 't')
          .replace(/chi/g, 't')
          .replace(/ti/g, 't')
          .replace(/ts/g, 't')
          .replace(/tz/g, 't')
          .replace(/tu/g, 't')
          .replace(/kh/g, 'k')
          .replace(/ph/g, 'f')
          .replace(/qu/g, 'k')
          .replace(/q/g, 'k')
          .replace(/ng/g, 'n')
          .replace(/w/g, 'v')
          .replace(/y/g, '')
          .replace(/h/g, '')
          .replace(/[aeiou]/g, '')
          .replace(/[^a-z0-9]/g, ''),
      )
      .filter(Boolean)
      .sort();

    return personTokens.join('|') || latin;
  }

  private normalizeGenreValue(value: string) {
    const cleaned = this.normalizeWhitespace(value);
    const key = cleaned.toLowerCase();

    const map: Record<string, string> = {
      action: 'Экшен',
      экшен: 'Экшен',
      fantasy: 'Фэнтези',
      фэнтези: 'Фэнтези',
      adventure: 'Приключения',
      приключения: 'Приключения',
      comedy: 'Комедия',
      комедия: 'Комедия',
      drama: 'Драма',
      драма: 'Драма',
      romance: 'Романтика',
      romantic: 'Романтика',
      романтика: 'Романтика',
      'sci-fi': 'Научная фантастика',
      scifi: 'Научная фантастика',
      'science fiction': 'Научная фантастика',
      'научная фантастика': 'Научная фантастика',
      thriller: 'Триллер',
      триллер: 'Триллер',
      horror: 'Ужасы',
      ужасы: 'Ужасы',
      mystery: 'Мистика',
      мистика: 'Мистика',
      crime: 'Криминал',
      криминал: 'Криминал',
      detective: 'Детектив',
      детектив: 'Детектив',
      animation: 'Анимация',
      анимация: 'Анимация',
      anime: 'Аниме',
      аниме: 'Аниме',
      historical: 'Исторический',
      исторический: 'Исторический',
      military: 'Военный',
      военный: 'Военный',
      music: 'Музыкальный',
      музыкальный: 'Музыкальный',
      sports: 'Спорт',
      спорт: 'Спорт',
      supernatural: 'Сверхъестественное',
      сверхъестественное: 'Сверхъестественное',
      psychological: 'Психологический',
      психологический: 'Психологический',
      family: 'Семейный',
      семейный: 'Семейный',
      school: 'Школа',
      школа: 'Школа',
      shounen: 'Сёнен',
      сенен: 'Сёнен',
      сёнен: 'Сёнен',
      shoujo: 'Сёдзе',
      shojo: 'Сёдзе',
      сёдзе: 'Сёдзе',
      josei: 'Дзёсей',
      дзёсей: 'Дзёсей',
      seinen: 'Сэйнэн',
      сэйнэн: 'Сэйнэн',
    };

    return map[key] ?? (this.hasCyrillic(cleaned) ? this.toTitleCase(cleaned) : cleaned);
  }

  private normalizeCountryValue(value: string) {
    const cleaned = this.normalizeWhitespace(value);
    const key = cleaned.toLowerCase();

    const map: Record<string, string> = {
      japan: 'Япония',
      япония: 'Япония',
      usa: 'США',
      'united states': 'США',
      'united states of america': 'США',
      сша: 'США',
      america: 'США',
      uk: 'Великобритания',
      'united kingdom': 'Великобритания',
      великобритания: 'Великобритания',
      england: 'Великобритания',
      russia: 'Россия',
      россия: 'Россия',
      china: 'Китай',
      китай: 'Китай',
      'south korea': 'Южная Корея',
      korea: 'Южная Корея',
      'republic of korea': 'Южная Корея',
      'южная корея': 'Южная Корея',
      france: 'Франция',
      франция: 'Франция',
      germany: 'Германия',
      германия: 'Германия',
      spain: 'Испания',
      испания: 'Испания',
      italy: 'Италия',
      италия: 'Италия',
      canada: 'Канада',
      канада: 'Канада',
      india: 'Индия',
      индия: 'Индия',
      thailand: 'Таиланд',
      таиланд: 'Таиланд',
      turkey: 'Турция',
      турция: 'Турция',
    };

    return map[key] ?? (this.hasCyrillic(cleaned) ? this.toTitleCase(cleaned) : cleaned);
  }

  private buildListKey(value: string, kind: 'generic' | 'genre' | 'country') {
    const normalized =
      kind === 'genre' ? this.normalizeGenreValue(value)
      : kind === 'country' ? this.normalizeCountryValue(value)
      : this.normalizeGenericListValue(value);

    if (kind === 'generic') {
      return this.buildPersonPhoneticKey(normalized);
    }

    return normalized
      .toLowerCase()
      .replace(/['"`’]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private choosePreferredListValue(current: string, next: string, kind: 'generic' | 'genre' | 'country') {
    const normalizedCurrent =
      kind === 'genre' ? this.normalizeGenreValue(current)
      : kind === 'country' ? this.normalizeCountryValue(current)
      : this.normalizeGenericListValue(current);
    const normalizedNext =
      kind === 'genre' ? this.normalizeGenreValue(next)
      : kind === 'country' ? this.normalizeCountryValue(next)
      : this.normalizeGenericListValue(next);

    if (this.hasCyrillic(normalizedNext) && !this.hasCyrillic(normalizedCurrent)) {
      return normalizedNext;
    }

    if (!this.hasCyrillic(normalizedNext) && this.hasCyrillic(normalizedCurrent)) {
      return normalizedCurrent;
    }

    if (normalizedNext.length > normalizedCurrent.length) {
      return normalizedNext;
    }

    return normalizedCurrent;
  }

  private unique(values: Array<string | undefined>, kind: 'generic' | 'genre' | 'country' = 'generic') {
    const resolved = new Map<string, string>();

    for (const raw of values) {
      if (!raw || !String(raw).trim()) {
        continue;
      }

      const value = String(raw);
      if (this.isPlaceholderListValue(value)) {
        continue;
      }
      const key = this.buildListKey(value, kind);
      if (!key) {
        continue;
      }
      const current = resolved.get(key);
      if (!current) {
        resolved.set(
          key,
          kind === 'genre'
            ? this.normalizeGenreValue(value)
            : kind === 'country'
              ? this.normalizeCountryValue(value)
              : this.normalizeGenericListValue(value),
        );
        continue;
      }

      resolved.set(key, this.choosePreferredListValue(current, value, kind));
    }

    return Array.from(resolved.values());
  }

  private cleanMetadata(metadata: NormalizedVideoMetadata): NormalizedVideoMetadata {
    return {
      ...metadata,
      countries: this.unique(metadata.countries ?? [], 'country'),
      genres: this.unique(metadata.genres ?? [], 'genre'),
      actors: this.unique(metadata.actors ?? []),
      directors: this.unique(metadata.directors ?? []),
      writers: this.unique(metadata.writers ?? []),
      studios: this.unique(metadata.studios ?? []),
      producers: this.unique(metadata.producers ?? []),
      operators: this.unique(metadata.operators ?? []),
      composers: this.unique(metadata.composers ?? []),
      artists: this.unique(metadata.artists ?? []),
      editors: this.unique(metadata.editors ?? []),
      title: metadata.title?.trim() || undefined,
      originalTitle: metadata.originalTitle?.trim() || undefined,
      description: metadata.description?.trim() || undefined,
      posterUrl: metadata.posterUrl?.trim() || undefined,
      releaseStartText: metadata.releaseStartText?.trim() || undefined,
      contentType: metadata.contentType?.trim() || undefined,
      expectedEpisodeCount: this.asPositiveNumber(metadata.expectedEpisodeCount),
      productionStatus: this.normalizeProductionStatus(metadata.productionStatus),
      ageRating: this.normalizeAgeRatingCode(metadata.ageRating),
      ageRestriction: this.normalizeAgeRestriction(metadata.ageRestriction ?? metadata.ageRating),
    };
  }

  private pickFirstUrl(values: unknown[], baseOrigin?: string) {
    for (const value of values) {
      if (typeof value !== 'string') {
        continue;
      }
      const trimmed = value.trim();
      if (!trimmed) {
        continue;
      }
      if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
      }
      if (baseOrigin && trimmed.startsWith('/')) {
        return `${baseOrigin.replace(/\/+$/, '')}${trimmed}`;
      }
    }
    return undefined;
  }

  private normalizeProductionStatus(value: unknown) {
    const normalized = String(value ?? '').trim().toLowerCase();
    if (!normalized) {
      return undefined;
    }

    if (['released', 'completed', 'finished', 'ended', 'completed airing', 'finished airing'].includes(normalized)) {
      return 'Завершён';
    }
    if (['ongoing', 'airing', 'currently airing', 'releasing'].includes(normalized)) {
      return 'Онгоинг';
    }
    if (['announced', 'anons', 'announcement', 'planned', 'tba', 'upcoming'].includes(normalized)) {
      return 'Анонс';
    }
    if (['production', 'in production', 'pre-production'].includes(normalized)) {
      return 'В производстве';
    }
    if (['post-production'].includes(normalized)) {
      return 'Постпродакшн';
    }
    if (['filming'].includes(normalized)) {
      return 'Съёмки';
    }
    return String(value).trim();
  }

  private normalizeAgeRatingCode(value: unknown) {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return undefined;
    }
    const normalized = raw.toUpperCase().replace(/_/g, '-').replace(/\s+/g, '');
    const map: Record<string, string> = {
      G: 'G',
      PG: 'PG',
      'PG-13': 'PG-13',
      R: 'R',
      'R+': 'R+',
      'R-PLUS': 'R+',
      RX: 'RX',
      'TV-G': 'TV-G',
      'TV-PG': 'TV-PG',
      'TV-14': 'TV-14',
      'TV-MA': 'TV-MA',
      'TV-Y': 'TV-Y',
      'TV-Y7': 'TV-Y7',
      NC17: 'NC-17',
      'NC-17': 'NC-17',
    };
    if (map[normalized]) {
      return map[normalized];
    }
    if (/^\d{1,2}\+?$/.test(normalized)) {
      return normalized.endsWith('+') ? normalized : `${normalized}+`;
    }
    return normalized;
  }

  private normalizeAgeRestriction(value: unknown) {
    const normalized = this.normalizeAgeRatingCode(value);
    if (!normalized) {
      return undefined;
    }
    if (/^\d{1,2}\+$/.test(normalized)) {
      return normalized;
    }
    const map: Record<string, string> = {
      G: '0+',
      'TV-G': '0+',
      'TV-Y': '0+',
      'TV-Y7': '6+',
      PG: '6+',
      'TV-PG': '6+',
      'PG-13': '12+',
      'TV-14': '12+',
      R: '18+',
      'R+': '18+',
      RX: '18+',
      'TV-MA': '18+',
      'NC-17': '18+',
    };
    return map[normalized] ?? undefined;
  }

  private normalizeContentType(value: unknown, context?: { isAnime?: boolean }) {
    const normalized = String(value ?? '').trim().toLowerCase();
    if (!normalized) {
      return context?.isAnime ? 'Аниме' : undefined;
    }

    if (context?.isAnime) {
      if (['tv', 'tv-series', 'serial', 'series', 'anime', 'ona'].includes(normalized)) {
        return 'Аниме сериал';
      }
      if (['movie', 'film', 'anime-movie'].includes(normalized)) {
        return 'Аниме фильм';
      }
      if (['ova', 'special', 'music'].includes(normalized)) {
        return normalized.toUpperCase();
      }
      return 'Аниме';
    }

    const map: Record<string, string> = {
      movie: 'Фильм',
      film: 'Фильм',
      'tv-series': 'TV Сериал',
      series: 'Сериал',
      serial: 'Сериал',
      'mini-series': 'Мини-сериал',
      episode: 'Эпизод',
      cartoon: 'Мультфильм',
      'animated-series': 'Анимационный сериал',
      tv: 'TV Сериал',
      drama: 'Дорама',
      special: 'Спецвыпуск',
      tvshow: 'ТВ-шоу',
      'tv-show': 'ТВ-шоу',
    };
    return map[normalized] ?? String(value).trim();
  }

  private isAnimeRequest(dto: ResolveVideoMetadataDto) {
    if (dto.shikimoriId) {
      return true;
    }

    const normalized = String(dto.contentType ?? '').trim().toLowerCase();
    return ['anime', 'аниме', 'аниме сериал', 'аниме фильм', 'ova', 'ona'].some((token) => normalized.includes(token));
  }

  private isAnimeMetadata(metadata: NormalizedVideoMetadata) {
    const normalized = String(metadata.contentType ?? '').trim().toLowerCase();
    return ['аниме', 'anime', 'ova', 'ona'].some((token) => normalized.includes(token));
  }

  private normalizeReleaseStartText(value: unknown) {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return undefined;
    }

    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('ru-RU');
    }
    return raw;
  }

  private hasAnimeGenre(genres: unknown) {
    return Array.isArray(genres)
      ? genres.some((genre: any) => String(genre?.name ?? genre?.slug ?? genre ?? '').toLowerCase().includes('anime'))
      : false;
  }
}
