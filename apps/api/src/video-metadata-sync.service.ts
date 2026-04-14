import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { VideoMetadataService } from './video-metadata.service';

@Injectable()
export class VideoMetadataSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VideoMetadataSyncService.name);
  private timer: NodeJS.Timeout | null = null;
  private syncInProgress = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly videoMetadataService: VideoMetadataService,
  ) {}

  onModuleInit() {
    if (process.env.VIDEO_METADATA_SYNC_ENABLED === 'false') {
      return;
    }

    const seconds = Number(process.env.VIDEO_METADATA_SYNC_INTERVAL_SECONDS ?? 21600);
    const intervalMs = Number.isFinite(seconds) && seconds >= 300 ? seconds * 1000 : 21_600_000;
    this.timer = setInterval(() => {
      void this.syncReleaseStatuses();
    }, intervalMs);

    // Delay the first sync a bit so API startup and Prisma pool warmup finish first.
    setTimeout(() => {
      void this.syncReleaseStatuses();
    }, 15_000);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async syncReleaseStatuses() {
    if (this.syncInProgress) {
      return;
    }

    this.syncInProgress = true;
    try {
      const videos = await this.prisma.video.findMany({
        where: {
          deletedAt: null,
          parentSeriesId: null,
          OR: [
            { kinopoiskId: { not: null } },
            { imdbId: { not: null } },
            { shikimoriId: { not: null } },
            { worldArtId: { not: null } },
            { mdlId: { not: null } },
          ],
        },
        select: {
          id: true,
          title: true,
          originalTitle: true,
          contentType: true,
          expectedEpisodeCount: true,
          productionStatus: true,
          isSeriesContainer: true,
          kinopoiskId: true,
          imdbId: true,
          shikimoriId: true,
          worldArtId: true,
          mdlId: true,
        },
        take: 500,
        orderBy: [{ metadataImportedAt: 'asc' }, { updatedAt: 'asc' }],
      });

      let updatedCount = 0;
      for (const video of videos) {
        try {
          const metadata = await this.videoMetadataService.resolve({
            titleQuery: video.originalTitle || video.title,
            contentType: video.contentType ?? undefined,
            kinopoiskId: video.kinopoiskId ?? undefined,
            imdbId: video.imdbId ?? undefined,
            shikimoriId: video.shikimoriId ?? undefined,
            worldArtId: video.worldArtId ?? undefined,
            mdlId: video.mdlId ?? undefined,
          });

          const nextExpectedEpisodeCount = metadata.expectedEpisodeCount ?? video.expectedEpisodeCount;
          const hasStatusChange = Boolean(metadata.productionStatus && metadata.productionStatus !== video.productionStatus);
          const hasEpisodeCountChange = nextExpectedEpisodeCount !== video.expectedEpisodeCount;

          if (!hasStatusChange && !hasEpisodeCountChange) {
            continue;
          }

          await this.prisma.video.update({
            where: { id: video.id },
            data: {
              productionStatus: metadata.productionStatus ?? video.productionStatus,
              expectedEpisodeCount: nextExpectedEpisodeCount,
              metadataImportedAt: new Date(),
            },
          });

          if (video.isSeriesContainer) {
            await this.prisma.video.updateMany({
              where: {
                parentSeriesId: video.id,
                deletedAt: null,
              },
              data: {
                productionStatus: metadata.productionStatus ?? video.productionStatus,
                expectedEpisodeCount: nextExpectedEpisodeCount,
                metadataImportedAt: new Date(),
              },
            });
          }

          updatedCount += 1;
        } catch (error) {
          this.logger.warn(
            `Не удалось синхронизировать release status для ${video.title}: ${error instanceof Error ? error.message : 'unknown error'}`,
          );
        }
      }

      if (updatedCount > 0) {
        this.logger.log(`Актуализирован статус релиза у ${updatedCount} видео.`);
      }
    } catch (error) {
      this.logger.warn(
        `Фоновая синхронизация release status пропущена: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      this.syncInProgress = false;
    }
  }
}
