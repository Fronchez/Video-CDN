import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateSeriesDto, UpdateEmbedDto, UpsertVideoDto } from './dto';
import { PrismaService } from './prisma.service';
import { AuditService } from './audit.service';
import { AuthUser } from './types';
import * as argon2 from 'argon2';
import { StorageService } from './storage.service';
import { ResolveVideoMetadataDto } from './dto';
import { NormalizedVideoMetadata, VideoMetadataService } from './video-metadata.service';
import { SettingsService } from './settings.service';
import { canUploadContent, isAdmin, isModerator } from './authz';
import { extname } from 'path';
import { Readable } from 'stream';

@Injectable()
export class VideosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly videoMetadataService: VideoMetadataService,
    private readonly settingsService: SettingsService,
  ) {}

  private asJsonArrayInput(value: Prisma.JsonValue | null | undefined) {
    return Array.isArray(value) ? (value as Prisma.InputJsonValue) : undefined;
  }

  private asStringArray(value: Prisma.JsonValue | null | undefined) {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];
  }

  private hasMetadataLookupOverrides(dto: ResolveVideoMetadataDto) {
    return Boolean(
      dto.kinopoiskId ||
      dto.imdbId ||
      dto.shikimoriId ||
      dto.worldArtId ||
      dto.mdlId ||
      dto.titleQuery?.trim(),
    );
  }

  private hasSeriesMetadataLookupOverrides(dto: CreateSeriesDto) {
    return Boolean(
      dto.kinopoiskId ||
      dto.imdbId ||
      dto.shikimoriId ||
      dto.worldArtId ||
      dto.mdlId ||
      dto.originalTitle?.trim() ||
      dto.title?.trim(),
    );
  }

  private toJsonArrayInput(value?: string[]) {
    return Array.isArray(value) && value.length ? (value as Prisma.InputJsonValue) : undefined;
  }

  async list(
    query: { category?: string; search?: string; status?: string; ownerId?: string; blockedOnly?: boolean; seriesOnly?: boolean; includeEpisodes?: boolean },
    actor?: AuthUser,
  ) {
    const actorIsModerator = actor ? isModerator(actor.roles) : false;
    const actorCanUpload = actor ? canUploadContent(actor.roles) : false;
    const isPublicCatalogRequest = !actor;

    if (query.blockedOnly && !actorIsModerator) {
      throw new ForbiddenException('Blocked registry is unavailable');
    }

    if (query.ownerId && (!actor || (actor.id !== query.ownerId && !actorIsModerator))) {
      throw new ForbiddenException('Owner-scoped listing is unavailable');
    }

    if (query.seriesOnly && !actorCanUpload) {
      throw new ForbiddenException('Series registry is unavailable');
    }

    const categorySlugs = query.category
      ? await this.resolveCategorySlugs(query.category)
      : [];

    const videos = await this.prisma.video.findMany({
      where: {
        deletedAt: null,
        ...(query.status && !isPublicCatalogRequest ? { status: query.status as never } : isPublicCatalogRequest ? { status: 'READY' } : {}),
        ...(query.ownerId ? { userId: query.ownerId } : {}),
        ...(query.seriesOnly ? { isSeriesContainer: true } : {}),
        ...(isPublicCatalogRequest
          ? {
              accessLevel: {
                in: ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'],
              },
            }
          : {}),
        ...(query.blockedOnly
          ? {
              OR: [
                { status: 'BLOCKED' },
                { geoBlockedEpisodesText: { not: null } },
                {
                  embedSettings: {
                    is: {
                      geoBlockedCountriesJson: {
                        not: Prisma.JsonNull,
                      },
                    },
                  },
                },
              ],
            }
          : {}),
        ...(query.search
          ? {
              OR: [
                { title: { contains: query.search, mode: 'insensitive' } },
                { originalTitle: { contains: query.search, mode: 'insensitive' } },
                { description: { contains: query.search, mode: 'insensitive' } },
                { kinopoiskId: { contains: query.search, mode: 'insensitive' } },
                { imdbId: { contains: query.search, mode: 'insensitive' } },
                { shikimoriId: { contains: query.search, mode: 'insensitive' } },
                { worldArtId: { contains: query.search, mode: 'insensitive' } },
                { mdlId: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(query.category
          ? {
              categories: {
                some: {
                  category: {
                    slug: {
                      in: categorySlugs,
                    },
                  },
                },
              },
            }
          : {}),
      },
      include: {
        owner: true,
        parentSeries: true,
        episodes: query.includeEpisodes && query.seriesOnly
          ? {
              where: { deletedAt: null },
              orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { dubbingOrder: 'asc' }, { createdAt: 'asc' }],
              select: {
                id: true,
                publicId: true,
                title: true,
                episodeTitle: true,
                dubbingLabel: true,
                dubbingOrder: true,
                seasonNumber: true,
                episodeNumber: true,
                status: true,
                accessLevel: true,
                createdAt: true,
              },
            }
          : false,
        categories: { include: { category: true } },
        variants: true,
        posters: true,
        embedSettings: true,
        processingJobs: {
          take: 1,
          orderBy: {
            updatedAt: 'desc',
          },
        },
        _count: { select: { views: true } },
      } as any,
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(videos.map((video) => this.withResolvedPoster(video)));
  }

  private async resolveCategorySlugs(categorySlug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug: categorySlug },
      include: { children: true },
    });

    if (!category) {
      return [categorySlug];
    }

    return [category.slug, ...category.children.map((child) => child.slug)];
  }

  async getByPublicId(publicIdOrSlug: string, actor?: AuthUser, includeRestricted = false) {
    const video = await this.prisma.video.findFirst({
      where: {
        OR: [{ publicId: publicIdOrSlug }, { slug: publicIdOrSlug }],
        deletedAt: null,
      },
      include: {
        owner: true,
        parentSeries: true,
        episodes: {
          where: {
            deletedAt: null,
          },
          orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }, { createdAt: 'asc' }],
          include: {
            posters: true,
            variants: true,
            subtitles: true,
          },
        },
        categories: { include: { category: true } },
        variants: true,
        posters: true,
        subtitles: true,
        embedSettings: true,
        processingJobs: {
          take: 1,
          orderBy: {
            updatedAt: 'desc',
          },
        },
      } as any,
    });
    if (!video) {
      throw new NotFoundException('Video not found');
    }

    const canAccessRestricted =
      includeRestricted ||
      Boolean(actor && (video.userId === actor.id || isModerator(actor.roles)));
    const isPubliclyVisible = video.status === 'READY' && ['PUBLIC', 'UNLISTED', 'DOMAIN_RESTRICTED'].includes(video.accessLevel);

    if (!isPubliclyVisible && !canAccessRestricted) {
      throw new NotFoundException('Video not found');
    }

    return this.withResolvedPoster(video);
  }

  async create(actor: AuthUser, dto: UpsertVideoDto) {
    const defaultEmbedSettings = await this.settingsService.getDefaultEmbedSettings();
    const video = await this.prisma.video.create({
      data: {
        userId: actor.id,
        parentSeriesId: dto.parentSeriesId,
        title: dto.title,
        slug: dto.slug,
        episodeTitle: dto.episodeTitle,
        dubbingLabel: dto.dubbingLabel,
        dubbingOrder: dto.dubbingOrder,
        originalTitle: dto.originalTitle,
        description: dto.description,
        releaseYear: dto.releaseYear,
        releaseStartText: dto.releaseStartText,
        contentType: dto.contentType,
        expectedEpisodeCount: dto.expectedEpisodeCount,
        isSeriesContainer: dto.isSeriesContainer ?? false,
        seasonNumber: dto.seasonNumber,
        episodeNumber: dto.episodeNumber,
        productionStatus: dto.productionStatus,
        ageRating: dto.ageRating,
        ageRestriction: dto.ageRestriction,
        kinopoiskId: dto.kinopoiskId,
        imdbId: dto.imdbId,
        shikimoriId: dto.shikimoriId,
        worldArtId: dto.worldArtId,
        mdlId: dto.mdlId,
        countriesJson: dto.countries,
        genresJson: dto.genres,
        actorsJson: dto.actors,
        directorsJson: dto.directors,
        writersJson: dto.writers,
        studiosJson: dto.studios,
        producersJson: dto.producers,
        operatorsJson: dto.operators,
        composersJson: dto.composers,
        artistsJson: dto.artists,
        editorsJson: dto.editors,
        accessLevel: dto.accessLevel as never,
        categories: dto.categoryIds
          ? {
              create: dto.categoryIds.map((categoryId) => ({ categoryId })),
            }
          : undefined,
        embedSettings: {
          create: defaultEmbedSettings,
        },
      } as any,
      include: { embedSettings: true },
    });
    await this.auditService.log({
      actor,
      action: 'videos.create',
      entityType: 'Video',
      entityId: video.id,
      metadata: dto,
    });
    return video;
  }

  async createSeries(actor: AuthUser, dto: CreateSeriesDto) {
    const defaultEmbedSettings = await this.settingsService.getDefaultEmbedSettings();
    let metadata: NormalizedVideoMetadata | null = null;

    if (this.hasSeriesMetadataLookupOverrides(dto)) {
      try {
        metadata = await this.videoMetadataService.resolve({
          kinopoiskId: dto.kinopoiskId,
          imdbId: dto.imdbId,
          shikimoriId: dto.shikimoriId,
          worldArtId: dto.worldArtId,
          mdlId: dto.mdlId,
          titleQuery: dto.originalTitle?.trim() || dto.title?.trim() || undefined,
          contentType: dto.contentType,
        });
      } catch {
        metadata = null;
      }
    }

    const normalizedLists = this.videoMetadataService.normalizeForStorage({
      countries: dto.countries?.length ? dto.countries : metadata?.countries ?? [],
      genres: dto.genres?.length ? dto.genres : metadata?.genres ?? [],
      actors: dto.actors?.length ? dto.actors : metadata?.actors ?? [],
      directors: dto.directors?.length ? dto.directors : metadata?.directors ?? [],
      writers: dto.writers?.length ? dto.writers : metadata?.writers ?? [],
      studios: dto.studios?.length ? dto.studios : metadata?.studios ?? [],
      producers: dto.producers?.length ? dto.producers : metadata?.producers ?? [],
      operators: dto.operators?.length ? dto.operators : metadata?.operators ?? [],
      composers: dto.composers?.length ? dto.composers : metadata?.composers ?? [],
      artists: dto.artists?.length ? dto.artists : metadata?.artists ?? [],
      editors: dto.editors?.length ? dto.editors : metadata?.editors ?? [],
    });

    const video = await this.prisma.video.create({
      data: {
        userId: actor.id,
        title: dto.title,
        slug: dto.slug,
        originalTitle: dto.originalTitle ?? metadata?.originalTitle,
        description: dto.description ?? metadata?.description,
        releaseYear: dto.releaseYear ?? metadata?.releaseYear,
        releaseStartText: dto.releaseStartText ?? metadata?.releaseStartText,
        contentType: dto.contentType ?? metadata?.contentType,
        expectedEpisodeCount: dto.expectedEpisodeCount ?? metadata?.expectedEpisodeCount,
        isSeriesContainer: true,
        productionStatus: dto.productionStatus ?? metadata?.productionStatus,
        ageRating: dto.ageRating ?? metadata?.ageRating,
        ageRestriction: dto.ageRestriction ?? metadata?.ageRestriction,
        kinopoiskId: dto.kinopoiskId ?? metadata?.kinopoiskId,
        imdbId: dto.imdbId ?? metadata?.imdbId,
        shikimoriId: dto.shikimoriId ?? metadata?.shikimoriId,
        worldArtId: dto.worldArtId ?? metadata?.worldArtId,
        mdlId: dto.mdlId ?? metadata?.mdlId,
        countriesJson: this.toJsonArrayInput(normalizedLists.countries),
        genresJson: this.toJsonArrayInput(normalizedLists.genres),
        actorsJson: this.toJsonArrayInput(normalizedLists.actors),
        directorsJson: this.toJsonArrayInput(normalizedLists.directors),
        writersJson: this.toJsonArrayInput(normalizedLists.writers),
        studiosJson: this.toJsonArrayInput(normalizedLists.studios),
        producersJson: this.toJsonArrayInput(normalizedLists.producers),
        operatorsJson: this.toJsonArrayInput(normalizedLists.operators),
        composersJson: this.toJsonArrayInput(normalizedLists.composers),
        artistsJson: this.toJsonArrayInput(normalizedLists.artists),
        editorsJson: this.toJsonArrayInput(normalizedLists.editors),
        metadataSource: metadata?.metadataSource,
        metadataImportedAt: metadata ? new Date() : undefined,
        status: 'READY',
        accessLevel: 'PUBLIC',
        categories: dto.categoryIds
          ? {
              create: dto.categoryIds.map((categoryId) => ({ categoryId })),
            }
          : undefined,
        embedSettings: {
          create: defaultEmbedSettings,
        },
      } as any,
      include: { embedSettings: true, categories: { include: { category: true } } },
    });

    const posterUrl = dto.metadataPosterUrl || metadata?.posterUrl;
    if (posterUrl) {
      await this.attachPosterFromUrl(video.id, video.userId, video.slug, posterUrl);
    }

    await this.auditService.log({
      actor,
      action: 'videos.create-series',
      entityType: 'Video',
      entityId: video.id,
      metadata: dto,
    });
    return this.getByPublicId(video.publicId, actor, true);
  }

  async update(actor: AuthUser, id: string, dto: Partial<UpsertVideoDto>) {
    const current = await this.prisma.video.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException('Video not found');
    }
    if (current.userId !== actor.id && !isModerator(actor.roles)) {
      throw new ForbiddenException('Cannot update this video');
    }

    const data: Prisma.VideoUpdateInput = {
      parentSeries: dto.parentSeriesId === undefined ? undefined : dto.parentSeriesId ? { connect: { id: dto.parentSeriesId } } : { disconnect: true },
      title: dto.title,
      slug: dto.slug,
      episodeTitle: dto.episodeTitle,
      dubbingLabel: dto.dubbingLabel,
      dubbingOrder: dto.dubbingOrder,
      originalTitle: dto.originalTitle,
      description: dto.description,
      releaseYear: dto.releaseYear,
      releaseStartText: dto.releaseStartText,
      contentType: dto.contentType,
      expectedEpisodeCount: dto.expectedEpisodeCount,
      isSeriesContainer: dto.isSeriesContainer,
      seasonNumber: dto.seasonNumber,
      episodeNumber: dto.episodeNumber,
      productionStatus: dto.productionStatus,
      ageRating: dto.ageRating,
      ageRestriction: dto.ageRestriction,
      kinopoiskId: dto.kinopoiskId,
      imdbId: dto.imdbId,
      shikimoriId: dto.shikimoriId,
      worldArtId: dto.worldArtId,
      mdlId: dto.mdlId,
      countriesJson: dto.countries,
      genresJson: dto.genres,
      actorsJson: dto.actors,
      directorsJson: dto.directors,
      writersJson: dto.writers,
      studiosJson: dto.studios,
      producersJson: dto.producers,
      operatorsJson: dto.operators,
      composersJson: dto.composers,
      artistsJson: dto.artists,
      editorsJson: dto.editors,
      accessLevel: dto.accessLevel as never,
    } as any;

    if (dto.categoryIds) {
      await this.prisma.videoCategory.deleteMany({ where: { videoId: id } });
      data.categories = {
        create: dto.categoryIds.map((categoryId) => ({ categoryId })),
      };
    }

    const video = await this.prisma.video.update({
      where: { id },
      data,
      include: { categories: { include: { category: true } }, embedSettings: true },
    });

    if (dto.metadataPosterUrl) {
      await this.attachPosterFromUrl(video.id, video.userId, video.slug, dto.metadataPosterUrl);
      return this.getByPublicId(video.publicId, actor, true);
    }

    await this.auditService.log({
      actor,
      action: 'videos.update',
      entityType: 'Video',
      entityId: id,
      metadata: dto,
    });
    return video;
  }

  async uploadPoster(actor: AuthUser, id: string, body: Readable, contentType?: string, contentLength?: number) {
    const video = await this.prisma.video.findUnique({
      where: { id },
      include: { posters: true },
    });

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    if (video.userId !== actor.id && !isModerator(actor.roles)) {
      throw new ForbiddenException('Cannot update poster for this video');
    }

    const mime = (contentType ?? '').toLowerCase();
    if (!mime.startsWith('image/')) {
      throw new BadRequestException('Poster upload supports image files only');
    }

    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const buffer = Buffer.concat(chunks);
    if (!buffer.byteLength) {
      throw new BadRequestException('Poster payload is empty');
    }

    await this.persistPosterBuffer(video.id, video.userId, video.slug, buffer, mime, this.detectImageExtension(mime, 'upload'));
    await this.auditService.log({
      actor,
      action: 'videos.poster-upload',
      entityType: 'Video',
      entityId: id,
      metadata: {
        contentType: mime,
        contentLength: contentLength ?? buffer.byteLength,
      },
    });

    return this.getByPublicId(video.publicId, actor, true);
  }

  async getPosterAsset(actor: AuthUser, id: string) {
    const video = await this.prisma.video.findUnique({
      where: { id },
      include: { posters: true },
    });

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    if (video.userId !== actor.id && !isModerator(actor.roles)) {
      throw new ForbiddenException('Cannot view poster for this video');
    }

    const posters = Array.isArray(video.posters) ? video.posters : [];
    const primaryPoster = posters.find((poster) => poster.isPrimary) ?? posters[0];

    if (!primaryPoster) {
      throw new NotFoundException('Poster not found');
    }

    return {
      bucketName: process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public',
      objectKey: primaryPoster.objectKey,
      contentType: this.detectPosterContentType(primaryPoster.objectKey),
    };
  }

  async getTimelineScreenshots(actor: AuthUser, id: string) {
    const video = await this.prisma.video.findUnique({
      where: { id },
      select: {
        id: true,
        publicId: true,
        userId: true,
        slug: true,
        title: true,
      },
    });

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    if (video.userId !== actor.id && !isModerator(actor.roles)) {
      throw new ForbiddenException('Cannot view screenshots for this video');
    }

    const bucketName = process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public';
    const prefix = `videos/${video.userId}/${video.slug}/timeline/`;
    const keys = (await this.storageService.listObjectKeys(bucketName, prefix))
      .filter((key) => key.endsWith('.jpg'))
      .sort();
    const selectedKeys = this.pickPreviewScreenshotKeys(keys, 5);

    return selectedKeys.map((objectKey, index) => {
      const fileName = objectKey.split('/').pop() ?? `${index + 1}.jpg`;
      return {
        fileName,
        url: `/videos/${video.id}/screenshots/${encodeURIComponent(fileName)}`,
      };
    });
  }

  async getTimelineScreenshotAsset(actor: AuthUser, id: string, fileName: string) {
    const video = await this.prisma.video.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        slug: true,
      },
    });

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    if (video.userId !== actor.id && !isModerator(actor.roles)) {
      throw new ForbiddenException('Cannot view screenshot for this video');
    }

    const safeFileName = fileName.split(/[\\/]/).pop()?.trim();
    if (!safeFileName || !/^[\w.-]+\.jpg$/i.test(safeFileName)) {
      throw new BadRequestException('Invalid screenshot file name');
    }

    return {
      bucketName: process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public',
      objectKey: `videos/${video.userId}/${video.slug}/timeline/${safeFileName}`,
      contentType: 'image/jpeg',
    };
  }

  private pickPreviewScreenshotKeys(keys: string[], limit: number) {
    if (keys.length <= limit) {
      return keys;
    }

    return Array.from({ length: limit }, (_, index) => {
      const position = Math.round((index * (keys.length - 1)) / (limit - 1));
      return keys[position];
    });
  }

  async resolveMetadata(actor: AuthUser, dto: ResolveVideoMetadataDto) {
    if (!canUploadContent(actor.roles)) {
      throw new ForbiddenException('Недостаточно прав для импорта метаданных');
    }
    return this.videoMetadataService.resolve(dto);
  }

  async getMetadataProviders(actor: AuthUser) {
    if (!canUploadContent(actor.roles)) {
      throw new ForbiddenException('Недостаточно прав для просмотра статусов провайдеров');
    }
    return this.videoMetadataService.getProviderStatuses();
  }

  async importMetadata(actor: AuthUser, id: string, dto: ResolveVideoMetadataDto) {
    const current = await this.prisma.video.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException('Video not found');
    }
    if (current.userId !== actor.id && !isModerator(actor.roles)) {
      throw new ForbiddenException('Cannot import metadata for this video');
    }

    const hasLookupOverrides = this.hasMetadataLookupOverrides(dto);
    const metadata = await this.videoMetadataService.resolve({
      kinopoiskId: dto.kinopoiskId ?? (hasLookupOverrides ? undefined : current.kinopoiskId ?? undefined),
      imdbId: dto.imdbId ?? (hasLookupOverrides ? undefined : current.imdbId ?? undefined),
      shikimoriId: dto.shikimoriId ?? (hasLookupOverrides ? undefined : current.shikimoriId ?? undefined),
      worldArtId: dto.worldArtId ?? (hasLookupOverrides ? undefined : current.worldArtId ?? undefined),
      mdlId: dto.mdlId ?? (hasLookupOverrides ? undefined : current.mdlId ?? undefined),
      titleQuery: dto.titleQuery?.trim() || (hasLookupOverrides ? undefined : current.originalTitle ?? current.title ?? undefined),
      preferProvider: dto.preferProvider,
      contentType: dto.contentType ?? current.contentType ?? undefined,
    });

    const normalizedLists = this.videoMetadataService.normalizeForStorage({
      countries: metadata.countries ?? [],
      genres: metadata.genres ?? [],
      actors: metadata.actors ?? [],
      directors: metadata.directors ?? [],
      writers: metadata.writers ?? [],
      studios: metadata.studios ?? [],
      producers: metadata.producers ?? [],
      operators: metadata.operators ?? [],
      composers: metadata.composers ?? [],
      artists: metadata.artists ?? [],
      editors: metadata.editors ?? [],
    });

    const scalarFallback = hasLookupOverrides ? null : undefined;
    const scalarOrCurrent = <T>(value: T | null | undefined, currentValue: T | null | undefined) =>
      value ?? (hasLookupOverrides ? scalarFallback : currentValue);

    const updated = await this.prisma.video.update({
      where: { id },
      data: {
        title: metadata.title ?? current.title,
        originalTitle: scalarOrCurrent(metadata.originalTitle, current.originalTitle),
        description: scalarOrCurrent(metadata.description, current.description),
        releaseYear: scalarOrCurrent(metadata.releaseYear, current.releaseYear),
        releaseStartText: scalarOrCurrent(metadata.releaseStartText, current.releaseStartText),
        contentType: scalarOrCurrent(metadata.contentType, current.contentType),
        expectedEpisodeCount: scalarOrCurrent(metadata.expectedEpisodeCount, current.expectedEpisodeCount),
        productionStatus: scalarOrCurrent(metadata.productionStatus, current.productionStatus),
        ageRating: scalarOrCurrent(metadata.ageRating, current.ageRating),
        ageRestriction: scalarOrCurrent(metadata.ageRestriction, current.ageRestriction),
        kinopoiskId: scalarOrCurrent(metadata.kinopoiskId ?? dto.kinopoiskId, current.kinopoiskId),
        imdbId: scalarOrCurrent(metadata.imdbId ?? dto.imdbId, current.imdbId),
        shikimoriId: scalarOrCurrent(metadata.shikimoriId ?? dto.shikimoriId, current.shikimoriId),
        worldArtId: scalarOrCurrent(metadata.worldArtId ?? dto.worldArtId, current.worldArtId),
        mdlId: scalarOrCurrent(metadata.mdlId ?? dto.mdlId, current.mdlId),
        countriesJson: normalizedLists.countries?.length ? normalizedLists.countries : Prisma.JsonNull,
        genresJson: normalizedLists.genres?.length ? normalizedLists.genres : Prisma.JsonNull,
        actorsJson: normalizedLists.actors?.length ? normalizedLists.actors : Prisma.JsonNull,
        directorsJson: normalizedLists.directors?.length ? normalizedLists.directors : Prisma.JsonNull,
        writersJson: normalizedLists.writers?.length ? normalizedLists.writers : Prisma.JsonNull,
        studiosJson: normalizedLists.studios?.length ? normalizedLists.studios : Prisma.JsonNull,
        producersJson: normalizedLists.producers?.length ? normalizedLists.producers : Prisma.JsonNull,
        operatorsJson: normalizedLists.operators?.length ? normalizedLists.operators : Prisma.JsonNull,
        composersJson: normalizedLists.composers?.length ? normalizedLists.composers : Prisma.JsonNull,
        artistsJson: normalizedLists.artists?.length ? normalizedLists.artists : Prisma.JsonNull,
        editorsJson: normalizedLists.editors?.length ? normalizedLists.editors : Prisma.JsonNull,
        metadataSource: metadata.metadataSource,
        metadataImportedAt: new Date(),
      },
      include: {
        owner: true,
        categories: { include: { category: true } },
        variants: true,
        posters: true,
        embedSettings: true,
        _count: { select: { views: true } },
      },
    });

    let resultVideo: any = updated;
    if (metadata.posterUrl) {
      await this.attachPosterFromUrl(updated.id, updated.userId, updated.slug, metadata.posterUrl);
      resultVideo = await this.getByPublicId(updated.publicId, actor, true);
    }

    if (current.isSeriesContainer) {
      await this.propagateSeriesMetadataToEpisodes(resultVideo.id, this.buildSeriesEpisodeMetadataPayload(resultVideo));
    }

    await this.auditService.log({
      actor,
      action: 'videos.import-metadata',
      entityType: 'Video',
      entityId: id,
      metadata,
    });

    return metadata.posterUrl ? resultVideo : this.withResolvedPoster(resultVideo);
  }

  private buildSeriesEpisodeMetadataPayload(video: any) {
    const primaryPoster = Array.isArray(video.posters)
      ? video.posters.find((poster: any) => poster.isPrimary) ?? video.posters[0]
      : null;
    const primaryPosterUrl = primaryPoster?.objectKey
      ? this.storageService.getPublicUrl(process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public', primaryPoster.objectKey)
      : video.primaryPosterUrl;

    return {
      originalTitle: video.originalTitle,
      description: video.description,
      releaseYear: video.releaseYear,
      releaseStartText: video.releaseStartText,
      contentType: video.contentType,
      expectedEpisodeCount: video.expectedEpisodeCount,
      productionStatus: video.productionStatus,
      ageRating: video.ageRating,
      ageRestriction: video.ageRestriction,
      kinopoiskId: video.kinopoiskId,
      imdbId: video.imdbId,
      shikimoriId: video.shikimoriId,
      worldArtId: video.worldArtId,
      mdlId: video.mdlId,
      countriesJson: video.countriesJson,
      genresJson: video.genresJson,
      actorsJson: video.actorsJson,
      directorsJson: video.directorsJson,
      writersJson: video.writersJson,
      studiosJson: video.studiosJson,
      producersJson: video.producersJson,
      operatorsJson: video.operatorsJson,
      composersJson: video.composersJson,
      artistsJson: video.artistsJson,
      editorsJson: video.editorsJson,
      metadataSource: video.metadataSource,
      metadataImportedAt: video.metadataImportedAt,
      primaryPosterUrl,
      posterObjectKey: primaryPoster?.objectKey ?? null,
      posterWidth: primaryPoster?.width ?? 1280,
      posterHeight: primaryPoster?.height ?? 720,
    };
  }

  private async propagateSeriesMetadataToEpisodes(
    seriesId: string,
    metadata: {
      originalTitle?: string | null;
      description?: string | null;
      releaseYear?: number | null;
      releaseStartText?: string | null;
      contentType?: string | null;
      expectedEpisodeCount?: number | null;
      productionStatus?: string | null;
      ageRating?: string | null;
      ageRestriction?: string | null;
      kinopoiskId?: string | null;
      imdbId?: string | null;
      shikimoriId?: string | null;
      worldArtId?: string | null;
      mdlId?: string | null;
      countriesJson?: Prisma.JsonValue | null;
      genresJson?: Prisma.JsonValue | null;
      actorsJson?: Prisma.JsonValue | null;
      directorsJson?: Prisma.JsonValue | null;
      writersJson?: Prisma.JsonValue | null;
      studiosJson?: Prisma.JsonValue | null;
      producersJson?: Prisma.JsonValue | null;
      operatorsJson?: Prisma.JsonValue | null;
      composersJson?: Prisma.JsonValue | null;
      artistsJson?: Prisma.JsonValue | null;
      editorsJson?: Prisma.JsonValue | null;
      metadataSource?: string | null;
      metadataImportedAt?: Date | null;
      primaryPosterUrl?: string | null;
      posterObjectKey?: string | null;
      posterWidth?: number | null;
      posterHeight?: number | null;
    },
  ) {
    await this.prisma.video.updateMany({
      where: {
        parentSeriesId: seriesId,
        deletedAt: null,
      },
      data: {
        originalTitle: metadata.originalTitle,
        description: metadata.description,
        releaseYear: metadata.releaseYear,
        releaseStartText: metadata.releaseStartText,
        contentType: metadata.contentType,
        expectedEpisodeCount: metadata.expectedEpisodeCount,
        productionStatus: metadata.productionStatus,
        ageRating: metadata.ageRating,
        ageRestriction: metadata.ageRestriction,
        kinopoiskId: metadata.kinopoiskId,
        imdbId: metadata.imdbId,
        shikimoriId: metadata.shikimoriId,
        worldArtId: metadata.worldArtId,
        mdlId: metadata.mdlId,
        countriesJson: metadata.countriesJson ?? Prisma.JsonNull,
        genresJson: metadata.genresJson ?? Prisma.JsonNull,
        actorsJson: metadata.actorsJson ?? Prisma.JsonNull,
        directorsJson: metadata.directorsJson ?? Prisma.JsonNull,
        writersJson: metadata.writersJson ?? Prisma.JsonNull,
        studiosJson: metadata.studiosJson ?? Prisma.JsonNull,
        producersJson: metadata.producersJson ?? Prisma.JsonNull,
        operatorsJson: metadata.operatorsJson ?? Prisma.JsonNull,
        composersJson: metadata.composersJson ?? Prisma.JsonNull,
        artistsJson: metadata.artistsJson ?? Prisma.JsonNull,
        editorsJson: metadata.editorsJson ?? Prisma.JsonNull,
        metadataSource: metadata.metadataSource,
        metadataImportedAt: metadata.metadataImportedAt ?? new Date(),
        primaryPosterUrl: metadata.primaryPosterUrl,
      } as any,
    });

    if (metadata.posterObjectKey) {
      const episodes = await this.prisma.video.findMany({
        where: {
          parentSeriesId: seriesId,
          deletedAt: null,
        },
        select: { id: true },
      });
      const episodeIds = episodes.map((episode) => episode.id);

      if (episodeIds.length) {
        await this.prisma.videoPoster.deleteMany({ where: { videoId: { in: episodeIds } } });
        await this.prisma.videoPoster.createMany({
          data: episodeIds.map((videoId) => ({
            videoId,
            objectKey: metadata.posterObjectKey!,
            width: metadata.posterWidth ?? 1280,
            height: metadata.posterHeight ?? 720,
            isPrimary: true,
          })),
        });
      }
    }
  }

  async moderate(actor: AuthUser, id: string, status: 'READY' | 'BLOCKED' | 'HIDDEN', moderationNotes?: string) {
    if (status === 'READY') {
      const videoWithVariants = await this.prisma.video.findUnique({
        where: { id },
        include: {
          variants: true,
        },
      });

      if (!videoWithVariants) {
        throw new NotFoundException('Video not found');
      }

      const hasMp4Variants = videoWithVariants.variants.some((variant) => variant.manifestType === 'MP4');
      const hasHlsVariants = videoWithVariants.variants.some((variant) => variant.manifestType === 'HLS');

      if (!hasMp4Variants || !hasHlsVariants) {
        throw new BadRequestException('Видео ещё не обработано полностью. Публикация доступна только после генерации MP4 и HLS качеств.');
      }
    }

    const video = await this.prisma.video.update({
      where: { id },
      data: {
        status,
        moderationNotes,
        publishedAt: status === 'READY' ? new Date() : undefined,
        hiddenAt: status === 'HIDDEN' ? new Date() : null,
      },
    });
    await this.auditService.log({
      actor,
      action: `moderation.${status.toLowerCase()}`,
      entityType: 'Video',
      entityId: id,
      metadata: { moderationNotes },
    });
    return video;
  }

  async softDelete(actor: AuthUser, id: string) {
    await this.prisma.video.update({
      where: { id },
      data: { status: 'DELETED', deletedAt: new Date() },
    });
    await this.auditService.log({
      actor,
      action: 'videos.delete',
      entityType: 'Video',
      entityId: id,
    });
    return { success: true };
  }

  async restore(actor: AuthUser, id: string) {
    await this.prisma.video.update({
      where: { id },
      data: { status: 'READY', deletedAt: null },
    });
    await this.auditService.log({
      actor,
      action: 'videos.restore',
      entityType: 'Video',
      entityId: id,
    });
    return { success: true };
  }

  async hardDelete(actor: AuthUser, id: string) {
    const video = await this.prisma.video.findUnique({
      where: { id },
      include: {
        originBucket: true,
        files: { include: { storageBucket: true } },
        variants: { include: { storageBucket: true } },
        subtitles: true,
        posters: true,
        uploadSession: true,
      },
    });

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    const originBucketName = video.originBucket?.bucketName;

    if (originBucketName && video.sourceObjectKey) {
      await this.storageService.deleteObject(originBucketName, video.sourceObjectKey);
    }

    await Promise.all(
      video.files.map((file) => this.storageService.deleteObject(file.storageBucket.bucketName, file.objectKey)),
    );

    await Promise.all(
      video.subtitles.map((subtitle) => {
        if (!originBucketName) {
          return Promise.resolve();
        }
        return this.storageService.deleteObject(originBucketName, subtitle.objectKey);
      }),
    );

    await Promise.all(
      video.posters.map((poster) => {
        if (!originBucketName) {
          return Promise.resolve();
        }
        return this.storageService.deleteObject(originBucketName, poster.objectKey);
      }),
    );

    await Promise.all(
      video.variants.flatMap((variant) => {
        const bucketName = variant.storageBucket.bucketName;
        return [
          this.storageService.deleteObject(bucketName, variant.playlistPath),
          this.storageService.deletePrefix(bucketName, variant.segmentPath),
        ];
      }),
    );

    if (video.uploadSession) {
      await this.prisma.uploadSession.delete({
        where: { id: video.uploadSession.id },
      });
    }

    await this.prisma.video.delete({
      where: { id },
    });

    await this.auditService.log({
      actor,
      action: 'videos.hard-delete',
      entityType: 'Video',
      entityId: id,
      metadata: {
        title: video.title,
        slug: video.slug,
        publicId: video.publicId,
      },
    });

    return { success: true };
  }

  async updateEmbed(actor: AuthUser, id: string, dto: UpdateEmbedDto) {
    const current = await this.prisma.video.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException('Video not found');
    }
    const actorIsAdmin = isAdmin(actor.roles);
    if (current.userId !== actor.id && !actorIsAdmin) {
      throw new ForbiddenException('Cannot modify embed settings');
    }
    if ((dto.geoBlockedCountries !== undefined || dto.geoBlockedEpisodesText !== undefined) && !actorIsAdmin) {
      throw new ForbiddenException('Only admins can modify GEO playback restrictions');
    }

    const embed = await this.prisma.embedSettings.upsert({
      where: { videoId: id },
      update: {
        autoplay: dto.autoplay,
        muted: dto.muted,
        controls: dto.controls,
        loop: dto.loop,
        disableDownload: dto.disableDownload,
        primaryColor: dto.primaryColor,
        logoText: dto.logoText,
        allowedDomainsJson: dto.allowedDomains,
        geoBlockedCountriesJson: dto.geoBlockedCountries,
      },
      create: {
        videoId: id,
        autoplay: dto.autoplay ?? false,
        muted: dto.muted ?? false,
        controls: dto.controls ?? true,
        loop: dto.loop ?? false,
        disableDownload: dto.disableDownload ?? true,
        primaryColor: dto.primaryColor ?? '#ff6b2c',
        logoText: dto.logoText ?? 'Video CDN',
        allowedDomainsJson: dto.allowedDomains ?? [],
        geoBlockedCountriesJson: dto.geoBlockedCountries ?? [],
      },
    });

    if (dto.geoBlockedEpisodesText !== undefined) {
      await this.prisma.video.update({
        where: { id },
        data: {
          geoBlockedEpisodesText: dto.geoBlockedEpisodesText?.trim() || null,
        },
      });
    }

    return embed;
  }

  async verifyPassword(videoId: string, password?: string) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId } });
    if (!video) {
      throw new NotFoundException('Video not found');
    }
    if (video.accessLevel !== 'PASSWORD_PROTECTED') {
      return true;
    }
    if (!password || !video.passwordHash) {
      return false;
    }
    return argon2.verify(video.passwordHash, password);
  }

  private async withResolvedPoster<T extends { posters?: { objectKey: string; isPrimary: boolean }[]; primaryPosterUrl?: string | null }>(
    video: T,
  ): Promise<T> {
    const posters = Array.isArray(video.posters) ? video.posters : [];
    const primaryPoster = posters.find((poster) => poster.isPrimary) ?? posters[0];

    if (!primaryPoster) {
      return video;
    }

    return {
      ...video,
      primaryPosterUrl: await this.storageService.getSignedDownloadUrl(
        process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public',
        primaryPoster.objectKey,
        3600,
      ),
    };
  }

  private async attachPosterFromUrl(videoId: string, userId: string, slug: string, posterUrl: string) {
    const normalizedUrl = posterUrl.trim();
    if (!/^https?:\/\//i.test(normalizedUrl)) {
      return;
    }

    const response = await fetch(normalizedUrl, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/jpeg,image/png,image/*,*/*;q=0.8',
        'User-Agent': 'VideoCDN Metadata Bot/1.0',
      },
    });

    if (!response.ok) {
      throw new BadRequestException(`Не удалось скачать постер: ${response.status} ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') ?? 'image/jpeg';
    if (!contentType.toLowerCase().startsWith('image/')) {
      throw new BadRequestException('Провайдер метаданных вернул не изображение для постера');
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!buffer.byteLength) {
      throw new BadRequestException('Постер из провайдера метаданных оказался пустым');
    }

    const extension = this.detectImageExtension(contentType, normalizedUrl);
    await this.persistPosterBuffer(videoId, userId, slug, buffer, contentType, extension);
  }

  private detectImageExtension(contentType: string, sourceUrl: string) {
    const mime = contentType.toLowerCase();
    if (mime.includes('png')) return '.png';
    if (mime.includes('webp')) return '.webp';
    if (mime.includes('avif')) return '.avif';
    if (mime.includes('gif')) return '.gif';
    if (mime.includes('svg')) return '.svg';
    const urlExt = extname(sourceUrl.split('?')[0] ?? '').toLowerCase();
    if (['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg'].includes(urlExt)) {
      return urlExt;
    }
    return '.jpg';
  }

  private detectPosterContentType(objectKey: string) {
    const lower = objectKey.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.avif')) return 'image/avif';
    if (lower.endsWith('.gif')) return 'image/gif';
    return 'image/jpeg';
  }

  private async persistPosterBuffer(
    videoId: string,
    userId: string,
    slug: string,
    buffer: Buffer,
    contentType: string,
    extension: string,
  ) {
    const bucketName = process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public';
    const existingPosters = await this.prisma.videoPoster.findMany({ where: { videoId } });

    await Promise.all(
      existingPosters.map((poster) => this.storageService.deleteObject(bucketName, poster.objectKey)),
    );

    const objectKey = `videos/${userId}/${slug}/posters/metadata-${Date.now()}${extension}`;
    await this.storageService.uploadObject(bucketName, objectKey, buffer, contentType, buffer.byteLength);
    await this.prisma.videoPoster.deleteMany({ where: { videoId } });
    await this.prisma.videoPoster.create({
      data: {
        videoId,
        objectKey,
        width: 1280,
        height: 720,
        isPrimary: true,
      },
    });
    await this.prisma.video.update({
      where: { id: videoId },
      data: {
        primaryPosterUrl: this.storageService.getPublicUrl(bucketName, objectKey),
      },
    });
  }
}
