import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { BulkImportItemDto, BulkImportRequestDto, CreateUploadSessionDto, ResolveVideoMetadataDto, WatchFolderImportDto } from './dto';
import { AuthUser } from './types';
import { VideosService } from './videos.service';
import { UploadsService } from './uploads.service';
import { VideoMetadataService } from './video-metadata.service';
import { StorageService } from './storage.service';
import { hasPermission } from './authz';
import { createReadStream } from 'fs';
import { mkdir, readFile, readdir, rename, stat } from 'fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'path';

type ImportedSubtitle = {
  language: string;
  label?: string;
  format?: string;
  sourcePath: string;
};

type ParsedWatchFile = {
  sourcePath: string;
  relativePath: string;
  type: 'movie' | 'episode';
  title: string;
  slug?: string;
  originalTitle?: string;
  description?: string;
  releaseYear?: number;
  releaseStartText?: string;
  contentType?: string;
  expectedEpisodeCount?: number;
  parentSeriesSlug?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  dubbingLabel?: string;
  dubbingOrder?: number;
  productionStatus?: string;
  ageRating?: string;
  ageRestriction?: string;
  kinopoiskId?: string;
  imdbId?: string;
  shikimoriId?: string;
  worldArtId?: string;
  mdlId?: string;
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
  categorySlugs: string[];
  accessLevel: 'PRIVATE';
  posterPath?: string;
  subtitles?: ImportedSubtitle[];
};

type ImportItem = ParsedWatchFile | (BulkImportItemDto & {
  releaseStartText?: string;
  contentType?: string;
  expectedEpisodeCount?: number;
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
  productionStatus?: string;
  ageRating?: string;
  ageRestriction?: string;
  posterPath?: string;
  subtitles?: ImportedSubtitle[];
});

@Injectable()
export class ImportsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ImportsService.name);
  private scanTimer: NodeJS.Timeout | null = null;
  private scanInProgress = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly videosService: VideosService,
    private readonly uploadsService: UploadsService,
    private readonly videoMetadataService: VideoMetadataService,
    private readonly storageService: StorageService,
  ) {}

  onModuleInit() {
    if (process.env.WATCH_FOLDER_AUTO_SCAN !== 'true') {
      return;
    }

    const seconds = Number(process.env.WATCH_FOLDER_SCAN_INTERVAL_SECONDS ?? 120);
    const intervalMs = Number.isFinite(seconds) && seconds > 10 ? seconds * 1000 : 120_000;
    this.scanTimer = setInterval(() => {
      void this.runAutoScan();
    }, intervalMs);
    void this.runAutoScan();
  }

  onModuleDestroy() {
    if (this.scanTimer) {
      clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
  }

  async importManifest(actor: AuthUser, dto: BulkImportRequestDto) {
    const results: Array<Record<string, unknown>> = [];

    for (const item of dto.items) {
      try {
        const imported = await this.importItem(actor, item, {
          autoResolveMetadata: dto.autoResolveMetadata ?? true,
          moveImportedFile: false,
          autoPublishAfterProcessing: dto.publishAfterImport ?? false,
        });
        results.push({ type: item.type, success: true, ...imported });
      } catch (error) {
        results.push({
          title: item.title,
          type: item.type,
          success: false,
          error: error instanceof Error ? error.message : 'Не удалось импортировать элемент',
        });
      }
    }

    return {
      imported: results.filter((item) => item.success).length,
      failed: results.filter((item) => !item.success).length,
      results,
    };
  }

  async previewWatchFolder() {
    const files = await this.collectWatchFiles();
    return {
      root: this.getWatchRoot(),
      count: files.length,
      files,
    };
  }

  async importWatchFolder(actor: AuthUser, dto: WatchFolderImportDto) {
    const files = await this.collectWatchFiles();
    const results: Array<Record<string, unknown>> = [];

    for (const file of files) {
      try {
        const imported = await this.importItem(
          actor,
          {
            ...file,
            slug: this.slugify(file.title),
          },
          {
            autoResolveMetadata: dto.autoResolveMetadata ?? true,
            moveImportedFile: dto.moveImportedFiles ?? true,
            autoPublishAfterProcessing: dto.publishAfterImport ?? false,
          },
        );
        results.push({ sourcePath: file.relativePath, success: true, ...imported });
      } catch (error) {
        results.push({
          sourcePath: file.relativePath,
          success: false,
          error: error instanceof Error ? error.message : 'Не удалось импортировать файл',
        });
      }
    }

    return {
      root: this.getWatchRoot(),
      imported: results.filter((item) => item.success).length,
      failed: results.filter((item) => !item.success).length,
      results,
    };
  }

  private async runAutoScan() {
    if (this.scanInProgress) {
      return;
    }

    const email =
      process.env.WATCH_FOLDER_IMPORT_USER_EMAIL ??
      process.env.SEED_ADMIN_EMAIL ??
      process.env.SEED_SUPER_ADMIN_EMAIL ??
      'owner@videocdn.local';

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      this.logger.warn(`Авто-скан watch folder пропущен: пользователь ${email} не найден`);
      return;
    }

    const actor: AuthUser = {
      id: user.id,
      email: user.email,
      status: user.status,
      roles: user.roles.map((entry) => entry.role.name),
      permissions: (() => {
        const permissions = Array.from(
          new Set(
            user.roles.flatMap((entry) => (entry.role.permissions ?? []).map((permissionEntry: any) => permissionEntry.permission.key)),
          ),
        );
        return hasPermission(permissions, '*') ? ['*'] : permissions;
      })(),
    };

    this.scanInProgress = true;
    try {
      const result = await this.importWatchFolder(actor, {
        autoResolveMetadata: true,
        moveImportedFiles: true,
        importUserEmail: email,
        publishAfterImport: process.env.WATCH_FOLDER_AUTO_PUBLISH === 'true',
      });
      if (result.imported || result.failed) {
        this.logger.log(`Авто-импорт watch folder: импортировано ${result.imported}, ошибок ${result.failed}`);
      }
    } catch (error) {
      this.logger.error(
        `Авто-импорт watch folder завершился ошибкой: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.scanInProgress = false;
    }
  }

  private async importItem(
    actor: AuthUser,
    rawItem: ImportItem,
    options: { autoResolveMetadata: boolean; moveImportedFile: boolean; autoPublishAfterProcessing: boolean },
  ) {
    const item = await this.enrichImportItem(rawItem, options.autoResolveMetadata);

    if (item.type === 'series' && !item.sourcePath) {
      const categoryIds = await this.resolveCategoryIds(item.categorySlugs ?? []);
      const series = await this.videosService.createSeries(actor, {
        title: item.title,
        slug: item.slug || this.slugify(item.title),
        originalTitle: item.originalTitle,
        description: item.description,
        releaseYear: item.releaseYear,
        categoryIds,
      });
      return { kind: 'series', publicId: series.publicId, title: series.title };
    }

    if (!item.sourcePath) {
      throw new Error(`Для ${item.title} не указан sourcePath`);
    }

    const safePath = this.resolveWithinWatchRoot(item.sourcePath);
    const fileStats = await stat(safePath);
    if (!fileStats.isFile()) {
      throw new Error(`Файл не найден: ${item.sourcePath}`);
    }

    const fileName = basename(safePath);
    let parentSeriesId: string | undefined;
    if (item.type === 'episode') {
      const container = await this.ensureSeriesContainer(actor, item);
      parentSeriesId = container.id;
    }

    const sessionPayload: CreateUploadSessionDto = {
      fileName,
      mimeType: this.detectMimeType(fileName),
      sizeBytes: Number(fileStats.size),
      title: item.title,
      slug: this.buildVideoSlug(item),
      parentSeriesId,
      episodeTitle: item.episodeTitle,
      dubbingLabel: item.dubbingLabel,
      seasonNumber: item.seasonNumber,
      episodeNumber: item.episodeNumber,
      dubbingOrder: item.dubbingOrder,
      originalTitle: item.originalTitle,
      description: item.description,
      releaseYear: item.releaseYear,
      releaseStartText: item.releaseStartText,
      contentType: item.contentType,
      expectedEpisodeCount: (item as any).expectedEpisodeCount,
      productionStatus: item.productionStatus,
      ageRating: item.ageRating,
      ageRestriction: item.ageRestriction,
      kinopoiskId: item.kinopoiskId,
      imdbId: item.imdbId,
      shikimoriId: item.shikimoriId,
      worldArtId: item.worldArtId,
      mdlId: item.mdlId,
      countries: item.countries,
      genres: item.genres,
      actors: item.actors,
      directors: item.directors,
      writers: item.writers,
      studios: item.studios,
      producers: item.producers,
      operators: item.operators,
      composers: item.composers,
      artists: item.artists,
      editors: item.editors,
    };

    const { session, video } = await this.uploadsService.createSession(actor, sessionPayload);
    const categoryIds = await this.resolveCategoryIds(item.categorySlugs ?? []);

    await this.prisma.video.update({
      where: { id: video.id },
      data: {
        accessLevel: item.accessLevel ?? 'PRIVATE',
        autoPublishAfterProcessing: options.autoPublishAfterProcessing,
      },
    });

    if (categoryIds.length) {
      await this.prisma.video.update({
        where: { id: video.id },
        data: {
          categories: {
            create: categoryIds.map((categoryId) => ({ categoryId })),
          },
        },
      });
    }

    await this.uploadsService.uploadBinary(actor, session.id, createReadStream(safePath), sessionPayload.mimeType, fileStats.size);
    await this.attachImportedAssets(video.id, video.userId, video.slug, item);
    await this.uploadsService.completeSession(actor, session.id);

    if (options.moveImportedFile) {
      await this.moveImportedFile(safePath);
    }

    return {
      kind: item.type,
      publicId: video.publicId,
      title: item.title,
      queued: true,
      sourcePath: item.sourcePath,
    };
  }

  private async enrichImportItem(item: ImportItem, autoResolveMetadata: boolean): Promise<ImportItem> {
    if (!autoResolveMetadata) {
      return item;
    }

    const metadataSeed: ResolveVideoMetadataDto = {
      titleQuery: item.title,
      kinopoiskId: item.kinopoiskId,
      imdbId: item.imdbId,
      shikimoriId: item.shikimoriId,
      worldArtId: item.worldArtId,
      mdlId: item.mdlId,
    };

    try {
      const metadata = await this.videoMetadataService.resolve(metadataSeed);
      return {
        ...item,
        title: item.title || metadata.title || 'Без названия',
        originalTitle: item.originalTitle ?? metadata.originalTitle,
        description: item.description ?? metadata.description,
        releaseYear: item.releaseYear ?? metadata.releaseYear,
        releaseStartText: (item as any).releaseStartText ?? metadata.releaseStartText,
        contentType: (item as any).contentType ?? metadata.contentType,
        expectedEpisodeCount: (item as any).expectedEpisodeCount ?? metadata.expectedEpisodeCount,
        productionStatus: (item as any).productionStatus ?? metadata.productionStatus,
        ageRating: (item as any).ageRating ?? metadata.ageRating,
        ageRestriction: (item as any).ageRestriction ?? metadata.ageRestriction,
        kinopoiskId: item.kinopoiskId ?? metadata.kinopoiskId,
        imdbId: item.imdbId ?? metadata.imdbId,
        shikimoriId: item.shikimoriId ?? metadata.shikimoriId,
        worldArtId: item.worldArtId ?? metadata.worldArtId,
        mdlId: item.mdlId ?? metadata.mdlId,
        countries: (item as any).countries ?? metadata.countries,
        genres: (item as any).genres ?? metadata.genres,
        actors: (item as any).actors ?? metadata.actors,
        directors: (item as any).directors ?? metadata.directors,
        writers: (item as any).writers ?? metadata.writers,
        studios: (item as any).studios ?? metadata.studios,
        producers: (item as any).producers ?? metadata.producers,
        operators: (item as any).operators ?? metadata.operators,
        composers: (item as any).composers ?? metadata.composers,
        artists: (item as any).artists ?? metadata.artists,
        editors: (item as any).editors ?? metadata.editors,
      };
    } catch {
      return item;
    }
  }

  private async ensureSeriesContainer(actor: AuthUser, item: ImportItem) {
    const fallbackSlug = item.parentSeriesSlug || this.slugify(item.title);
    const existing = await this.prisma.video.findFirst({
      where: {
        isSeriesContainer: true,
        OR: [{ slug: fallbackSlug }, { title: item.title }],
      },
    });

    if (existing) {
      return existing;
    }

    const categoryIds = await this.resolveCategoryIds(item.categorySlugs ?? []);
    return this.videosService.createSeries(actor, {
      title: item.title,
      slug: fallbackSlug,
      originalTitle: item.originalTitle,
      description: item.description,
      releaseYear: item.releaseYear,
      expectedEpisodeCount: (item as any).expectedEpisodeCount,
      categoryIds,
    });
  }

  private async resolveCategoryIds(slugs: string[]) {
    if (!slugs.length) {
      return [];
    }

    const categories = await this.prisma.category.findMany({
      where: {
        slug: {
          in: slugs,
        },
      },
      select: { id: true },
    });

    return categories.map((item) => item.id);
  }

  private buildVideoSlug(item: ImportItem) {
    if (item.slug) {
      return item.slug;
    }

    if (item.type === 'episode') {
      const seriesSlug = item.parentSeriesSlug || this.slugify(item.title);
      const season = String(item.seasonNumber ?? 1).padStart(2, '0');
      const episode = String(item.episodeNumber ?? 1).padStart(2, '0');
      const dub = item.dubbingLabel ? `-${this.slugify(item.dubbingLabel)}` : '';
      return `${seriesSlug}-s${season}e${episode}${dub}`;
    }

    return this.slugify(item.title);
  }

  private slugify(value: string) {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-');
  }

  private detectMimeType(fileName: string) {
    const extension = extname(fileName).toLowerCase();
    switch (extension) {
      case '.mkv':
        return 'video/x-matroska';
      case '.mov':
        return 'video/quicktime';
      case '.webm':
        return 'video/webm';
      default:
        return 'video/mp4';
    }
  }

  private getWatchRoot() {
    return resolve(process.env.WATCH_FOLDER_PATH ?? '/watch');
  }

  private resolveWithinWatchRoot(targetPath: string) {
    const watchRoot = this.getWatchRoot();
    const resolvedTarget = resolve(targetPath.startsWith(watchRoot) ? targetPath : join(watchRoot, targetPath));
    if (!resolvedTarget.startsWith(watchRoot)) {
      throw new Error('Файл находится вне watch folder');
    }
    return resolvedTarget;
  }

  private async collectWatchFiles() {
    const watchRoot = this.getWatchRoot();
    const entries = await this.walkDirectory(watchRoot);
    return entries
      .filter((filePath) => this.isVideoFile(filePath))
      .filter((filePath) => !relative(watchRoot, filePath).startsWith('_processed'))
      .filter((filePath) => !relative(watchRoot, filePath).startsWith('_failed'))
      .map((filePath) => this.parseWatchFile(filePath));
  }

  private async walkDirectory(dir: string): Promise<string[]> {
    const items = await readdir(dir, { withFileTypes: true }).catch(() => []);
    const files: string[] = [];

    for (const item of items) {
      const fullPath = join(dir, item.name);
      if (item.isDirectory()) {
        files.push(...(await this.walkDirectory(fullPath)));
      } else if (item.isFile()) {
        files.push(fullPath);
      }
    }

    return files;
  }

  private parseWatchFile(filePath: string): ParsedWatchFile {
    const watchRoot = this.getWatchRoot();
    const relativePath = relative(watchRoot, filePath);
    const segments = relativePath.split(sep);
    const area = (segments[0] ?? '').toLowerCase();
    const fileName = basename(filePath, extname(filePath));

    const seasonMatch =
      relativePath.match(/(?:season|сезон|s)\s*0?(\d{1,2})/i) ??
      fileName.match(/s(\d{1,2})/i);
    const episodeMatch = fileName.match(/e(\d{1,3})/i) ?? fileName.match(/(?:серия|episode)\s*0?(\d{1,3})/i);
    const dubMatch =
      fileName.match(/\[(.+?)\]$/) ??
      fileName.match(/-\s*([^-]+)$/);

    if (area === 'series' || area === 'serials' || area === 'anime') {
      const seriesTitle = segments[1] ?? fileName.replace(/\bs\d{1,2}e\d{1,3}\b/gi, '').trim();
      const seasonNumber = seasonMatch?.[1] ? Number(seasonMatch[1]) : 1;
      const episodeNumber = episodeMatch?.[1] ? Number(episodeMatch[1]) : 1;
      const categorySlugs =
        area === 'anime'
          ? seasonNumber > 1 || episodeMatch ? ['anime-series'] : ['anime']
          : ['serials'];

      return {
        sourcePath: filePath,
        relativePath,
        type: 'episode',
        title: seriesTitle.replace(/[_\.]+/g, ' ').trim(),
        parentSeriesSlug: this.slugify(seriesTitle),
        seasonNumber,
        episodeNumber,
        episodeTitle: fileName.replace(/\bs\d{1,2}e\d{1,3}\b/gi, '').replace(/\[(.+?)\]$/, '').replace(/-\s*([^-]+)$/, '').replace(/[_\.]+/g, ' ').trim(),
        dubbingLabel: dubMatch?.[1]?.replace(/[_\.]+/g, ' ').trim(),
        categorySlugs,
        accessLevel: 'PRIVATE',
      };
    }

    const categorySlugs =
      area === 'anime-movies'
        ? ['anime-films']
        : area === 'anime'
        ? ['anime-films']
        : ['films'];

    return {
      sourcePath: filePath,
      relativePath,
      type: 'movie',
      title: fileName.replace(/[_\.]+/g, ' ').trim(),
      categorySlugs,
      accessLevel: 'PRIVATE',
    };
  }

  private isVideoFile(filePath: string) {
    return ['.mp4', '.mkv', '.mov', '.webm'].includes(extname(filePath).toLowerCase());
  }

  private async attachImportedAssets(videoId: string, userId: string, slug: string, item: ImportItem) {
    if (item.posterPath) {
      const posterPath = this.resolveWithinWatchRoot(item.posterPath);
      const posterStats = await stat(posterPath).catch(() => null);
      if (posterStats?.isFile()) {
        const bucket = await this.ensurePublicBucket();
        const objectKey = `videos/${userId}/${slug}/posters/imported${extname(posterPath).toLowerCase() || '.jpg'}`;
        const buffer = await readFile(posterPath);

        await this.storageService.uploadObject(
          bucket.bucketName,
          objectKey,
          buffer,
          this.detectImageMimeType(posterPath),
          buffer.byteLength,
        );

        await this.prisma.videoPoster.deleteMany({
          where: { videoId },
        });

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
            primaryPosterUrl: this.storageService.getPublicUrl(bucket.bucketName, objectKey),
          },
        });
      }
    }

    if (item.subtitles?.length) {
      const originBucketName = process.env.S3_BUCKET_ORIGIN ?? 'videocdn-origin';

      await this.prisma.videoSubtitle.deleteMany({
        where: { videoId },
      });

      for (const subtitle of item.subtitles) {
        const subtitlePath = this.resolveWithinWatchRoot(subtitle.sourcePath);
        const subtitleStats = await stat(subtitlePath).catch(() => null);
        if (!subtitleStats?.isFile()) {
          continue;
        }

        const normalizedFormat = (subtitle.format ?? extname(subtitlePath).replace('.', '') ?? 'vtt').toLowerCase();
        const extension = extname(subtitlePath).toLowerCase() || `.${normalizedFormat}`;
        const objectKey = `videos/${userId}/${slug}/subtitles/${subtitle.language.toLowerCase()}-${this.slugify(
          subtitle.label || subtitle.language,
        )}${extension}`;
        const buffer = await readFile(subtitlePath);

        await this.storageService.uploadObject(
          originBucketName,
          objectKey,
          buffer,
          this.detectSubtitleMimeType(normalizedFormat),
          buffer.byteLength,
        );

        await this.prisma.videoSubtitle.create({
          data: {
            videoId,
            language: subtitle.language,
            label: subtitle.label || subtitle.language.toUpperCase(),
            objectKey,
            format: normalizedFormat,
          },
        });
      }
    }
  }

  private async ensurePublicBucket() {
    const bucketName = process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public';
    const found = await this.prisma.storageBucket.findFirst({
      where: { bucketName },
    });

    if (found) {
      return found;
    }

    return this.prisma.storageBucket.create({
      data: {
        name: 'Public Playback',
        provider: 'MINIO',
        bucketName,
        endpoint: process.env.S3_ENDPOINT ?? 'http://minio:9000',
        publicBaseUrl: process.env.S3_PUBLIC_ENDPOINT ?? 'http://localhost:9000',
        isOrigin: false,
        isActive: true,
      },
    });
  }

  private detectImageMimeType(filePath: string) {
    switch (extname(filePath).toLowerCase()) {
      case '.png':
        return 'image/png';
      case '.webp':
        return 'image/webp';
      case '.gif':
        return 'image/gif';
      default:
        return 'image/jpeg';
    }
  }

  private detectSubtitleMimeType(format: string) {
    switch (format.toLowerCase()) {
      case 'srt':
        return 'application/x-subrip';
      case 'ass':
      case 'ssa':
        return 'text/plain';
      case 'ttml':
      case 'xml':
        return 'application/ttml+xml';
      default:
        return 'text/vtt';
    }
  }

  private async moveImportedFile(sourcePath: string) {
    const watchRoot = this.getWatchRoot();
    const relativePath = relative(watchRoot, sourcePath);
    const targetPath = join(watchRoot, '_processed', relativePath);
    await mkdir(dirname(targetPath), { recursive: true });
    await rename(sourcePath, targetPath);
  }
}
