import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { CreateUploadSessionDto } from './dto';
import { StorageService } from './storage.service';
import { AuthUser } from './types';
import { Readable } from 'stream';
import { VideoMetadataService } from './video-metadata.service';
import { extname } from 'path';

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly videoMetadataService: VideoMetadataService,
  ) {}

  async createSession(user: AuthUser, dto: CreateUploadSessionDto) {
    const dbUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!dbUser.canUpload) {
      throw new BadRequestException('Upload rights are disabled for this account');
    }

    const enrichedDto = await this.enrichSessionMetadata(dto);
    const originBucket = await this.prisma.storageBucket.findFirstOrThrow({ where: { isOrigin: true, isActive: true } });
    const uploadKey = `videos/${user.id}/${enrichedDto.slug}/source/${Date.now()}-${enrichedDto.fileName}`;

    const video = await this.prisma.video.create({
      data: {
        userId: user.id,
        parentSeriesId: enrichedDto.parentSeriesId,
        title: enrichedDto.title,
        slug: enrichedDto.slug,
        episodeTitle: enrichedDto.episodeTitle,
        dubbingLabel: enrichedDto.dubbingLabel,
        dubbingOrder: enrichedDto.dubbingOrder,
        originalTitle: enrichedDto.originalTitle,
        description: enrichedDto.description,
        releaseYear: enrichedDto.releaseYear,
        releaseStartText: enrichedDto.releaseStartText,
        contentType: enrichedDto.contentType,
        expectedEpisodeCount: enrichedDto.expectedEpisodeCount,
        seasonNumber: enrichedDto.seasonNumber,
        episodeNumber: enrichedDto.episodeNumber,
        productionStatus: enrichedDto.productionStatus,
        ageRating: enrichedDto.ageRating,
        ageRestriction: enrichedDto.ageRestriction,
        kinopoiskId: enrichedDto.kinopoiskId,
        imdbId: enrichedDto.imdbId,
        shikimoriId: enrichedDto.shikimoriId,
        worldArtId: enrichedDto.worldArtId,
        mdlId: enrichedDto.mdlId,
        countriesJson: enrichedDto.countries,
        genresJson: enrichedDto.genres,
        actorsJson: enrichedDto.actors,
        directorsJson: enrichedDto.directors,
        writersJson: enrichedDto.writers,
        studiosJson: enrichedDto.studios,
        producersJson: enrichedDto.producers,
        operatorsJson: enrichedDto.operators,
        composersJson: enrichedDto.composers,
        artistsJson: enrichedDto.artists,
        editorsJson: enrichedDto.editors,
        status: 'UPLOADED',
        accessLevel: 'PRIVATE',
        sourceMimeType: enrichedDto.mimeType,
        sourceObjectKey: uploadKey,
        fileSizeBytes: BigInt(enrichedDto.sizeBytes),
        originBucketId: originBucket.id,
      } as any,
    });

    if (enrichedDto.metadataPosterUrl) {
      await this.attachPosterFromUrl(video.id, user.id, enrichedDto.slug, enrichedDto.metadataPosterUrl);
    }

    const session = await this.prisma.uploadSession.create({
      data: {
        userId: user.id,
        videoId: video.id,
        fileName: enrichedDto.fileName,
        mimeType: enrichedDto.mimeType,
        sizeBytes: BigInt(enrichedDto.sizeBytes),
        uploadKey,
      },
    });

    const uploadUrl = await this.storageService.getUploadUrl(originBucket.bucketName, uploadKey, enrichedDto.mimeType);

    await this.prisma.processingJob.create({
      data: {
        videoId: video.id,
        type: 'TRANSCODE',
        status: 'PENDING',
        payload: { uploadSessionId: session.id },
      },
    });

    return { session, video, uploadUrl };
  }

  private async enrichSessionMetadata(dto: CreateUploadSessionDto): Promise<CreateUploadSessionDto> {
    if (!dto.parentSeriesId) {
      return dto;
    }

    const parentSeries = await this.prisma.video.findUnique({
      where: { id: dto.parentSeriesId },
    });

    if (!parentSeries) {
      return dto;
    }

    const inherited: CreateUploadSessionDto = {
      ...dto,
      title: dto.title || parentSeries.title,
      originalTitle: dto.originalTitle ?? parentSeries.originalTitle ?? undefined,
      description: dto.description ?? parentSeries.description ?? undefined,
      metadataPosterUrl: dto.metadataPosterUrl ?? parentSeries.primaryPosterUrl ?? undefined,
      releaseYear: dto.releaseYear ?? parentSeries.releaseYear ?? undefined,
      releaseStartText: dto.releaseStartText ?? parentSeries.releaseStartText ?? undefined,
      contentType: dto.contentType ?? parentSeries.contentType ?? undefined,
      expectedEpisodeCount: dto.expectedEpisodeCount ?? parentSeries.expectedEpisodeCount ?? undefined,
      productionStatus: dto.productionStatus ?? parentSeries.productionStatus ?? undefined,
      ageRating: dto.ageRating ?? parentSeries.ageRating ?? undefined,
      ageRestriction: dto.ageRestriction ?? parentSeries.ageRestriction ?? undefined,
      kinopoiskId: dto.kinopoiskId ?? parentSeries.kinopoiskId ?? undefined,
      imdbId: dto.imdbId ?? parentSeries.imdbId ?? undefined,
      shikimoriId: dto.shikimoriId ?? parentSeries.shikimoriId ?? undefined,
      worldArtId: dto.worldArtId ?? parentSeries.worldArtId ?? undefined,
      mdlId: dto.mdlId ?? parentSeries.mdlId ?? undefined,
      countries: this.normalizeJsonStringArray(dto.countries) ?? this.normalizeJsonStringArray(parentSeries.countriesJson),
      genres: this.normalizeJsonStringArray(dto.genres) ?? this.normalizeJsonStringArray(parentSeries.genresJson),
      actors: this.normalizeJsonStringArray(dto.actors) ?? this.normalizeJsonStringArray(parentSeries.actorsJson),
      directors: this.normalizeJsonStringArray(dto.directors) ?? this.normalizeJsonStringArray(parentSeries.directorsJson),
      writers: this.normalizeJsonStringArray(dto.writers) ?? this.normalizeJsonStringArray(parentSeries.writersJson),
      studios: this.normalizeJsonStringArray(dto.studios) ?? this.normalizeJsonStringArray(parentSeries.studiosJson),
      producers: this.normalizeJsonStringArray(dto.producers) ?? this.normalizeJsonStringArray((parentSeries as any).producersJson),
      operators: this.normalizeJsonStringArray(dto.operators) ?? this.normalizeJsonStringArray((parentSeries as any).operatorsJson),
      composers: this.normalizeJsonStringArray(dto.composers) ?? this.normalizeJsonStringArray((parentSeries as any).composersJson),
      artists: this.normalizeJsonStringArray(dto.artists) ?? this.normalizeJsonStringArray((parentSeries as any).artistsJson),
      editors: this.normalizeJsonStringArray(dto.editors) ?? this.normalizeJsonStringArray((parentSeries as any).editorsJson),
    };

    try {
      const metadata = await this.videoMetadataService.resolve({
        titleQuery: inherited.originalTitle || inherited.title,
        contentType: inherited.contentType,
        kinopoiskId: inherited.kinopoiskId,
        imdbId: inherited.imdbId,
        shikimoriId: inherited.shikimoriId,
        worldArtId: inherited.worldArtId,
        mdlId: inherited.mdlId,
      });

      return {
        ...inherited,
        title: inherited.title || metadata.title || parentSeries.title,
        originalTitle: inherited.originalTitle ?? metadata.originalTitle,
        description: inherited.description ?? metadata.description,
        metadataPosterUrl: inherited.metadataPosterUrl ?? metadata.posterUrl,
        releaseYear: inherited.releaseYear ?? metadata.releaseYear,
        releaseStartText: inherited.releaseStartText ?? metadata.releaseStartText,
        contentType: inherited.contentType ?? metadata.contentType,
        expectedEpisodeCount: inherited.expectedEpisodeCount ?? metadata.expectedEpisodeCount,
        productionStatus: inherited.productionStatus ?? metadata.productionStatus,
        ageRating: inherited.ageRating ?? metadata.ageRating,
        ageRestriction: inherited.ageRestriction ?? metadata.ageRestriction,
        kinopoiskId: inherited.kinopoiskId ?? metadata.kinopoiskId,
        imdbId: inherited.imdbId ?? metadata.imdbId,
        shikimoriId: inherited.shikimoriId ?? metadata.shikimoriId,
        worldArtId: inherited.worldArtId ?? metadata.worldArtId,
        mdlId: inherited.mdlId ?? metadata.mdlId,
        countries: inherited.countries?.length ? inherited.countries : metadata.countries,
        genres: inherited.genres?.length ? inherited.genres : metadata.genres,
        actors: inherited.actors?.length ? inherited.actors : metadata.actors,
        directors: inherited.directors?.length ? inherited.directors : metadata.directors,
        writers: inherited.writers?.length ? inherited.writers : metadata.writers,
        studios: inherited.studios?.length ? inherited.studios : metadata.studios,
        producers: inherited.producers?.length ? inherited.producers : metadata.producers,
        operators: inherited.operators?.length ? inherited.operators : metadata.operators,
        composers: inherited.composers?.length ? inherited.composers : metadata.composers,
        artists: inherited.artists?.length ? inherited.artists : metadata.artists,
        editors: inherited.editors?.length ? inherited.editors : metadata.editors,
      };
    } catch {
      return inherited;
    }
  }

  private normalizeJsonStringArray(value: unknown): string[] | undefined {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : undefined;
  }

  async completeSession(user: AuthUser, sessionId: string) {
    const session = await this.prisma.uploadSession.findFirstOrThrow({
      where: { id: sessionId, userId: user.id },
      include: { video: true },
    });
    await this.prisma.uploadSession.update({
      where: { id: sessionId },
      data: { status: 'UPLOADED' },
    });
    if (!session.videoId) {
      throw new BadRequestException('Upload session is not linked to a video');
    }
    await this.prisma.video.update({
      where: { id: session.videoId },
      data: { status: 'QUEUED' },
    });
    return session;
  }

  async uploadBinary(
    user: AuthUser,
    sessionId: string,
    body: Readable,
    contentType?: string,
    contentLength?: number,
  ) {
    const session = await this.prisma.uploadSession.findFirstOrThrow({
      where: { id: sessionId, userId: user.id },
      include: {
        video: {
          include: {
            originBucket: true,
          },
        },
      },
    });

    if (!session.video?.originBucket) {
      throw new BadRequestException('Origin bucket is not configured for this upload session');
    }

    await this.storageService.uploadObject(
      session.video.originBucket.bucketName,
      session.uploadKey,
      body,
      contentType ?? session.mimeType,
      contentLength,
    );

    await this.prisma.uploadSession.update({
      where: { id: sessionId },
      data: { status: 'BINARY_UPLOADED' },
    });

    return { success: true };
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

    await Promise.all(existingPosters.map((poster) => this.storageService.deleteObject(bucketName, poster.objectKey)));

    const objectKey = `videos/${userId}/${slug}/posters/metadata${extension}`;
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
