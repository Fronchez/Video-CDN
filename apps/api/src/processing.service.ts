import { Injectable, Logger } from '@nestjs/common';
import { ProcessingJobStatus } from '@prisma/client';
import { mkdir, mkdtemp, readFile, readdir, rm, stat } from 'fs/promises';
import { tmpdir } from 'os';
import { basename, join } from 'path';
import { spawn } from 'child_process';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';
import { SettingsService } from './settings.service';

type ProbeData = {
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
};

type TimelinePreview = {
  timeSeconds: number;
  objectKey: string;
};

const QUALITY_PROFILES = [
  { label: '360p', width: 640, height: 360, bitrateKbps: 700 },
  { label: '480p', width: 854, height: 480, bitrateKbps: 1200 },
  { label: '720p', width: 1280, height: 720, bitrateKbps: 2500 },
  { label: '1080p', width: 1920, height: 1080, bitrateKbps: 5000 },
] as const;

type HardwareAccelMode = 'cpu' | 'nvidia' | 'qsv' | 'vaapi';
type StorageProfile = 'balanced' | 'compact';

@Injectable()
export class ProcessingService {
  private readonly logger = new Logger(ProcessingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly settingsService: SettingsService,
  ) {}

  async processNextBatch(limit = 3) {
    await this.ensureDemoAsset();
    await this.ensureQualityVariants();
    await this.requeueStaleRunningJobs();

    await this.prisma.processingJob.updateMany({
      where: {
        status: ProcessingJobStatus.FAILED,
        OR: [
          {
            lastError: {
              contains: "No such filter: 'iw):-2'",
            },
          },
          {
            lastError: {
              contains: 'width not divisible by 2',
            },
          },
        ],
      },
      data: {
        status: ProcessingJobStatus.RETRYING,
      },
    });

    const jobs = await this.prisma.processingJob.findMany({
      where: { status: { in: [ProcessingJobStatus.PENDING, ProcessingJobStatus.RETRYING] } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      include: {
        video: {
          include: {
            originBucket: true,
          },
        },
      },
    });

    for (const job of jobs) {
      await this.processJob(job.id);
    }
  }

  private async requeueStaleRunningJobs() {
    const staleAfterMinutes = Number(process.env.PROCESSING_STALE_RUNNING_MINUTES ?? 60);
    const staleAfterMs = Number.isFinite(staleAfterMinutes) && staleAfterMinutes > 0
      ? staleAfterMinutes * 60_000
      : 60 * 60_000;
    const staleBefore = new Date(Date.now() - staleAfterMs);

    const result = await this.prisma.processingJob.updateMany({
      where: {
        status: ProcessingJobStatus.RUNNING,
        updatedAt: {
          lt: staleBefore,
        },
      },
      data: {
        status: ProcessingJobStatus.RETRYING,
        lastError: 'Recovered stale RUNNING job after worker restart or timeout',
      },
    });

    if (result.count > 0) {
      this.logger.warn(`Recovered ${result.count} stale RUNNING processing job(s)`);
    }
  }

  async processJob(jobId: string) {
    const job = await this.prisma.processingJob.findUniqueOrThrow({
      where: { id: jobId },
      include: {
        video: {
          include: {
            originBucket: true,
            embedSettings: true,
          },
        },
      },
    });

    const video = job.video;
    const previousStatus = video.status;
    const originBucket = video.originBucket;

    if (!originBucket || !video.sourceObjectKey) {
      await this.failJob(job.id, video.id, 'Source object is not configured', job.attempts + 1, previousStatus);
      return;
    }

    const exists = await this.storageService.objectExists(originBucket.bucketName, video.sourceObjectKey);
    if (!exists) {
      await this.failJob(job.id, video.id, 'Source object does not exist in storage', job.attempts + 1, previousStatus);
      return;
    }

    await this.prisma.processingJob.update({
      where: { id: job.id },
      data: {
        status: ProcessingJobStatus.RUNNING,
        attempts: { increment: 1 },
        payload: {
          ...(typeof job.payload === 'object' && job.payload ? (job.payload as object) : {}),
          progressPercent: 5,
          progressStage: 'Подготовка исходного файла',
        },
      },
    });

    await this.prisma.video.update({
      where: { id: video.id },
      data: {
        status: previousStatus === 'READY' || previousStatus === 'HIDDEN' ? previousStatus : 'PROCESSING',
      },
    });

    const workdir = await mkdtemp(join(tmpdir(), 'videocdn-'));

    try {
      const sourcePath = join(workdir, basename(video.sourceObjectKey));
      const playbackPath = join(workdir, 'playback.mp4');

      await this.storageService.downloadObjectToFile(originBucket.bucketName, video.sourceObjectKey, sourcePath);
      await this.updateJobProgress(job.id, 12, 'Анализируем исходное видео');

      const probe = await this.probeVideo(sourcePath);
      await this.updateJobProgress(job.id, 18, 'Создаём playback MP4');
      await this.generatePlaybackMp4(sourcePath, playbackPath, 1280, 720, 2200, 'playback');
      const qualityProfiles = this.getQualityProfiles(probe.width, probe.height);
      await this.updateJobProgress(job.id, 34, 'Подготавливаем набор качеств');

      const publicBucket = await this.getOrCreatePublicBucket();
      const playbackObjectKey = `videos/${video.userId}/${video.slug}/playback/playback.mp4`;
      const timelinePrefix = `videos/${video.userId}/${video.slug}/timeline`;

      await this.updateJobProgress(job.id, 40, 'Загружаем base playback');

      await this.storageService.uploadObject(
        publicBucket.bucketName,
        playbackObjectKey,
        await readFile(playbackPath),
        'video/mp4',
      );

      await this.generateTimelinePreviews({
        sourcePath,
        outputDir: join(workdir, 'timeline'),
        durationSeconds: probe.durationSeconds,
        bucketName: publicBucket.bucketName,
        objectPrefix: timelinePrefix,
      });
      await this.updateJobProgress(job.id, 52, 'Генерируем MP4-варианты качества');

      const generatedVariants = [];
      for (const profile of qualityProfiles) {
        const variantPath = join(workdir, `${profile.label}.mp4`);
        const variantObjectKey = `videos/${video.userId}/${video.slug}/variants/${profile.label}.mp4`;

        await this.updateJobProgress(job.id, 52, `Генерируем MP4 ${profile.label}`);
        await this.generatePlaybackMp4(
          sourcePath,
          variantPath,
          profile.width,
          profile.height,
          profile.bitrateKbps,
          profile.label,
        );
        const variantBuffer = await readFile(variantPath);

        await this.storageService.uploadObject(
          publicBucket.bucketName,
          variantObjectKey,
          variantBuffer,
          'video/mp4',
        );

        generatedVariants.push({
          ...profile,
          objectKey: variantObjectKey,
          sizeBytes: BigInt(variantBuffer.byteLength),
        });
      }
      await this.updateJobProgress(job.id, 72, 'Генерируем HLS-потоки');

      const generatedHlsVariants = [];
      for (const profile of qualityProfiles) {
        const hlsDir = join(workdir, `hls-${profile.label}`);
        const playlistObjectKey = `videos/${video.userId}/${video.slug}/hls/${profile.label}/index.m3u8`;
        const segmentPrefix = `videos/${video.userId}/${video.slug}/hls/${profile.label}`;

        await this.updateJobProgress(job.id, 72, `Генерируем HLS ${profile.label}`);
        await mkdir(hlsDir, { recursive: true });
        await this.generateHlsVariant(
          sourcePath,
          hlsDir,
          profile.width,
          profile.height,
          profile.bitrateKbps,
          profile.label,
        );

        const files = await readdir(hlsDir);

        for (const fileName of files) {
          const objectKey = `${segmentPrefix}/${fileName}`;
          const contentType = fileName.endsWith('.m3u8')
            ? 'application/vnd.apple.mpegurl'
            : 'video/mp2t';

          await this.storageService.uploadObject(
            publicBucket.bucketName,
            objectKey,
            await readFile(join(hlsDir, fileName)),
            contentType,
          );
        }

        generatedHlsVariants.push({
          ...profile,
          objectKey: playlistObjectKey,
          segmentPrefix,
        });
      }
      await this.updateJobProgress(job.id, 88, 'Сохраняем варианты и метаданные');

      await this.prisma.videoFile.deleteMany({
        where: {
          videoId: video.id,
          isSource: false,
        },
      });

      await this.prisma.videoFile.createMany({
        data: [
          {
            videoId: video.id,
            storageBucketId: publicBucket.id,
            objectKey: playbackObjectKey,
            sizeBytes: BigInt((await readFile(playbackPath)).byteLength),
            mimeType: 'video/mp4',
            isSource: false,
          },
          ...generatedVariants.map((variant) => ({
            videoId: video.id,
            storageBucketId: publicBucket.id,
            objectKey: variant.objectKey,
            sizeBytes: variant.sizeBytes,
            mimeType: 'video/mp4',
            isSource: false,
          })),
        ],
      });

      await this.prisma.videoVariant.deleteMany({
        where: {
          videoId: video.id,
          manifestType: { in: ['MP4', 'HLS'] },
        },
      });

      await this.prisma.videoVariant.createMany({
        data: [
          ...generatedVariants.map((variant) => ({
            videoId: video.id,
            storageBucketId: publicBucket.id,
            label: variant.label,
            width: variant.width,
            height: variant.height,
            bitrateKbps: variant.bitrateKbps,
            codec: 'h264/aac',
            playlistPath: variant.objectKey,
            segmentPath: variant.objectKey,
            manifestType: 'MP4',
            sizeBytes: variant.sizeBytes,
          })),
          ...generatedHlsVariants.map((variant) => ({
            videoId: video.id,
            storageBucketId: publicBucket.id,
            label: variant.label,
            width: variant.width,
            height: variant.height,
            bitrateKbps: variant.bitrateKbps,
            codec: 'h264/aac',
            playlistPath: variant.objectKey,
            segmentPath: variant.segmentPrefix,
            manifestType: 'HLS',
            sizeBytes: null,
          })),
        ],
      });

      if (!video.embedSettings) {
        const defaultEmbedSettings = await this.settingsService.getDefaultEmbedSettings();
        await this.prisma.embedSettings.create({
          data: { videoId: video.id, ...defaultEmbedSettings },
        });
      }

      const shouldPublish =
        video.slug === 'launch-demo-stream' || Boolean((video as typeof video & { autoPublishAfterProcessing?: boolean }).autoPublishAfterProcessing);

      await this.prisma.video.update({
        where: { id: video.id },
        data: {
          durationSeconds: probe.durationSeconds ?? undefined,
          status: shouldPublish ? 'READY' : 'HIDDEN',
          publishedAt: shouldPublish ? new Date() : video.publishedAt,
        },
      });

      if (this.shouldDeleteSourceAfterProcessing() && originBucket.bucketName && video.sourceObjectKey) {
        await this.updateJobProgress(job.id, 96, 'Очищаем исходный файл');
        await this.cleanupSourceAfterProcessing(video.id, originBucket.bucketName, video.sourceObjectKey);
      }

      await this.prisma.processingJob.update({
        where: { id: job.id },
        data: {
          status: ProcessingJobStatus.SUCCESS,
          payload: {
            ...(typeof job.payload === 'object' && job.payload ? (job.payload as object) : {}),
            progressPercent: 100,
            progressStage: 'Обработка завершена',
          },
        },
      });
    } catch (error) {
      this.logger.error(`Processing failed for ${video.slug}: ${error instanceof Error ? error.message : String(error)}`);
      await this.failJob(
        job.id,
        video.id,
        error instanceof Error ? error.message : 'Unknown processing error',
        job.attempts + 1,
        previousStatus,
      );
    } finally {
      await rm(workdir, { recursive: true, force: true });
    }
  }

  private async ensureDemoAsset() {
    const video = await this.prisma.video.findFirst({
      where: { slug: 'launch-demo-stream' },
      include: { originBucket: true },
    });

    if (!video?.originBucket || !video.sourceObjectKey) {
      return;
    }

    const exists = await this.storageService.objectExists(video.originBucket.bucketName, video.sourceObjectKey);
    if (exists) {
      return;
    }

    const workdir = await mkdtemp(join(tmpdir(), 'videocdn-demo-'));
    const sourcePath = join(workdir, 'demo-source.mp4');

    try {
      await mkdir(workdir, { recursive: true });
      await this.runProcess(
        process.env.FFMPEG_PATH ?? 'ffmpeg',
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'testsrc=size=1280x720:rate=30',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=880:sample_rate=48000',
          '-t',
          '12',
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-shortest',
          sourcePath,
        ],
        workdir,
      );

      await this.storageService.uploadObject(
        video.originBucket.bucketName,
        video.sourceObjectKey,
        await readFile(sourcePath),
        'video/mp4',
      );

      const existingJob = await this.prisma.processingJob.findFirst({
        where: {
          videoId: video.id,
          status: { in: [ProcessingJobStatus.PENDING, ProcessingJobStatus.RUNNING, ProcessingJobStatus.RETRYING] },
        },
      });

      if (!existingJob) {
        await this.prisma.processingJob.create({
          data: {
            videoId: video.id,
            type: 'TRANSCODE',
            status: ProcessingJobStatus.PENDING,
            payload: { generatedDemo: true },
          },
        });
      }

      await this.prisma.video.update({
        where: { id: video.id },
        data: { status: 'QUEUED' },
      });
    } catch (error) {
      this.logger.error(`Failed to ensure demo asset: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      await rm(workdir, { recursive: true, force: true });
    }
  }

  private async ensureQualityVariants() {
    const videos = await this.prisma.video.findMany({
      where: {
        deletedAt: null,
        sourceObjectKey: { not: null },
        status: { in: ['READY', 'HIDDEN', 'FAILED', 'QUEUED'] },
      },
      include: {
        variants: {
          include: {
            storageBucket: true,
          },
        },
      },
      take: 10,
    });

    for (const video of videos) {
      const hasMp4Variants = video.variants.some((variant) => variant.manifestType === 'MP4');
      const hlsVariants = video.variants.filter((variant) => variant.manifestType === 'HLS' && variant.storageBucket);
      const hlsChecks = await Promise.all(
        hlsVariants.map((variant) =>
          this.storageService.objectExists(variant.storageBucket!.bucketName, variant.playlistPath),
        ),
      );
      const hasValidHls = hlsChecks.some(Boolean);
      const timelineKeys = await this.storageService.listObjectKeys(
        process.env.S3_BUCKET_PUBLIC ?? 'videocdn-public',
        `videos/${video.userId}/${video.slug}/timeline/`,
      );
      const hasTimelinePreviews = timelineKeys.some((key) => key.endsWith('.jpg'));

      if (hasMp4Variants && hasValidHls && hasTimelinePreviews) {
        continue;
      }

      const existingJob = await this.prisma.processingJob.findFirst({
        where: {
          videoId: video.id,
          status: { in: [ProcessingJobStatus.PENDING, ProcessingJobStatus.RUNNING, ProcessingJobStatus.RETRYING] },
        },
      });

      if (existingJob) {
        continue;
      }

      await this.prisma.processingJob.create({
        data: {
          videoId: video.id,
          type: 'TRANSCODE',
          status: ProcessingJobStatus.PENDING,
          payload: { reason: 'ensure-quality-variants' },
        },
      });
    }
  }

  private async generateTimelinePreviews(params: {
    sourcePath: string;
    outputDir: string;
    durationSeconds: number | null;
    bucketName: string;
    objectPrefix: string;
  }) {
    const durationSeconds = params.durationSeconds ?? 0;
    if (durationSeconds <= 0) {
      return [] satisfies TimelinePreview[];
    }

    const intervalSeconds = this.getTimelinePreviewInterval(durationSeconds);
    const timestamps = this.getTimelinePreviewTimestamps(durationSeconds, intervalSeconds);

    await mkdir(params.outputDir, { recursive: true });
    await this.storageService.deletePrefix(params.bucketName, `${params.objectPrefix}/`);

    const uploaded: TimelinePreview[] = [];

    for (const timeSeconds of timestamps) {
      const fileName = `${String(timeSeconds).padStart(4, '0')}.jpg`;
      const framePath = join(params.outputDir, fileName);
      const objectKey = `${params.objectPrefix}/${fileName}`;

      const generatedFramePath = await this.generateTimelinePreviewFrame(
        params.sourcePath,
        framePath,
        timeSeconds,
        durationSeconds,
      );

      if (!generatedFramePath) {
        this.logger.warn(`Skipping timeline preview at ${timeSeconds}s because ffmpeg did not create a frame`);
        continue;
      }

      await this.storageService.uploadObject(
        params.bucketName,
        objectKey,
        await readFile(generatedFramePath),
        'image/jpeg',
      );

      uploaded.push({ timeSeconds, objectKey });
    }

    return uploaded;
  }

  private async generateTimelinePreviewFrame(
    sourcePath: string,
    framePath: string,
    timeSeconds: number,
    durationSeconds: number,
  ) {
    const fallbackSecond = Math.max(0, Math.min(timeSeconds - 1, Math.floor(durationSeconds - 2)));
    const attempts = Array.from(new Set([timeSeconds, fallbackSecond]));

    for (const attemptSecond of attempts) {
      await rm(framePath, { force: true });

      try {
        await this.runProcess(
          process.env.FFMPEG_PATH ?? 'ffmpeg',
          [
            '-y',
            '-ss',
            String(attemptSecond),
            '-i',
            sourcePath,
            '-frames:v',
            '1',
            '-q:v',
            '4',
            '-vf',
            'scale=320:-2:force_original_aspect_ratio=decrease:force_divisible_by=2',
            framePath,
          ],
          process.cwd(),
        );
      } catch (error) {
        this.logger.warn(
          `Failed to generate timeline preview at ${attemptSecond}s: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }

      if (await this.isReadableFile(framePath)) {
        return framePath;
      }
    }

    return null;
  }

  private async isReadableFile(filePath: string) {
    try {
      const info = await stat(filePath);
      return info.isFile() && info.size > 0;
    } catch {
      return false;
    }
  }

  private getTimelinePreviewInterval(durationSeconds: number) {
    if (durationSeconds <= 20) return 1;
    if (durationSeconds <= 90) return 2;
    if (durationSeconds <= 5 * 60) return 5;
    if (durationSeconds <= 20 * 60) return 10;
    return 20;
  }

  private getTimelinePreviewTimestamps(durationSeconds: number, intervalSeconds: number) {
    const timestamps: number[] = [];
    const lastSafeSecond = Math.max(0, Math.floor(durationSeconds - 2));

    for (let second = 0; second <= lastSafeSecond; second += intervalSeconds) {
      timestamps.push(second);
    }

    if (!timestamps.includes(lastSafeSecond)) {
      timestamps.push(lastSafeSecond);
    }

    return timestamps;
  }

  private async getOrCreatePublicBucket() {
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

  private async probeVideo(sourcePath: string): Promise<ProbeData> {
    const output = await this.runProcessCapture(
      process.env.FFPROBE_PATH ?? 'ffprobe',
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_streams',
        '-show_format',
        sourcePath,
      ],
      process.cwd(),
    );

    const parsed = JSON.parse(output);
    const duration = parsed?.format?.duration ? Number(parsed.format.duration) : null;
    const normalizedDuration = typeof duration === 'number' && Number.isFinite(duration) ? duration : null;
    const videoStream = Array.isArray(parsed?.streams)
      ? parsed.streams.find((stream: { codec_type?: string }) => stream.codec_type === 'video')
      : null;
    const width = typeof videoStream?.width === 'number' ? videoStream.width : null;
    const height = typeof videoStream?.height === 'number' ? videoStream.height : null;

    return {
      durationSeconds: normalizedDuration === null ? null : Math.round(normalizedDuration),
      width,
      height,
    };
  }

  private async generatePoster(sourcePath: string, posterPath: string) {
    await this.runProcess(
      process.env.FFMPEG_PATH ?? 'ffmpeg',
      [
        '-y',
        '-i',
        sourcePath,
        '-ss',
        '00:00:01',
        '-vframes',
        '1',
        '-vf',
        'scale=1280:-1:force_original_aspect_ratio=decrease',
        posterPath,
      ],
      process.cwd(),
    );
  }

  private async generatePlaybackMp4(
    sourcePath: string,
    playbackPath: string,
    targetWidth = 1280,
    targetHeight = 720,
    bitrateKbps = 2200,
    qualityLabel = 'playback',
  ) {
    const scaleArg = `scale=w=${targetWidth}:h=${targetHeight}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
    const accelMode = this.getHardwareAccelMode();
    const tunedBitrateKbps = this.tuneBitrateKbps(qualityLabel, bitrateKbps);
    const audioBitrate = this.getAudioBitrateKbps();

    try {
      await this.runProcess(
        process.env.FFMPEG_PATH ?? 'ffmpeg',
        [
          '-y',
          '-i',
          sourcePath,
          ...this.getFilterArgs(accelMode, scaleArg),
          ...this.getEncoderArgs(accelMode, tunedBitrateKbps),
          '-c:a',
          'aac',
          '-b:a',
          `${audioBitrate}k`,
          '-movflags',
          '+faststart',
          playbackPath,
        ],
        process.cwd(),
      );
    } catch {
      const fallbackMode: HardwareAccelMode = 'cpu';
      try {
        await this.runProcess(
          process.env.FFMPEG_PATH ?? 'ffmpeg',
          [
            '-y',
            '-i',
            sourcePath,
            ...this.getFilterArgs(fallbackMode, scaleArg),
            ...this.getEncoderArgs(fallbackMode, tunedBitrateKbps),
            '-c:a',
            'aac',
            '-b:a',
            `${audioBitrate}k`,
            '-movflags',
            '+faststart',
            playbackPath,
          ],
          process.cwd(),
        );
      } catch {
        await this.runProcess(
          process.env.FFMPEG_PATH ?? 'ffmpeg',
          [
            '-y',
            '-i',
            sourcePath,
            '-vf',
            scaleArg,
            '-c:v',
            'mpeg4',
            '-q:v',
            '5',
            '-c:a',
            'aac',
            '-b:a',
            `${audioBitrate}k`,
            '-movflags',
            '+faststart',
            playbackPath,
          ],
          process.cwd(),
        );
      }
    }
  }

  private async generateHlsVariant(
    sourcePath: string,
    outputDir: string,
    targetWidth: number,
    targetHeight: number,
    bitrateKbps: number,
    qualityLabel: string,
  ) {
    const accelMode = this.getHardwareAccelMode();
    const scaleArg = `scale=w=${targetWidth}:h=${targetHeight}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
    const tunedBitrateKbps = this.tuneBitrateKbps(qualityLabel, bitrateKbps);
    const audioBitrate = this.getAudioBitrateKbps();
    const hlsTime = this.getHlsSegmentDuration();
    try {
      await this.runProcess(
        process.env.FFMPEG_PATH ?? 'ffmpeg',
        [
          '-y',
          '-i',
          sourcePath,
          ...this.getFilterArgs(accelMode, scaleArg),
          ...this.getEncoderArgs(accelMode, tunedBitrateKbps),
          '-g',
          '48',
          '-keyint_min',
          '48',
          '-sc_threshold',
          '0',
          '-c:a',
          'aac',
          '-b:a',
          `${audioBitrate}k`,
          '-ar',
          '48000',
          '-hls_time',
          String(hlsTime),
          '-hls_playlist_type',
          'vod',
          '-hls_flags',
          'independent_segments',
          '-hls_segment_filename',
          join(outputDir, 'segment-%03d.ts'),
          join(outputDir, 'index.m3u8'),
        ],
        process.cwd(),
      );
    } catch {
      const fallbackMode: HardwareAccelMode = 'cpu';
      await this.runProcess(
        process.env.FFMPEG_PATH ?? 'ffmpeg',
        [
          '-y',
          '-i',
          sourcePath,
          ...this.getFilterArgs(fallbackMode, scaleArg),
          ...this.getEncoderArgs(fallbackMode, tunedBitrateKbps),
          '-g',
          '48',
          '-keyint_min',
          '48',
          '-sc_threshold',
          '0',
          '-c:a',
          'aac',
          '-b:a',
          `${audioBitrate}k`,
          '-ar',
          '48000',
          '-hls_time',
          String(hlsTime),
          '-hls_playlist_type',
          'vod',
          '-hls_flags',
          'independent_segments',
          '-hls_segment_filename',
          join(outputDir, 'segment-%03d.ts'),
          join(outputDir, 'index.m3u8'),
        ],
        process.cwd(),
      );
    }
  }

  private getHardwareAccelMode(): HardwareAccelMode {
    const value = (process.env.VIDEO_TRANSCODE_ACCEL ?? 'cpu').trim().toLowerCase();
    if (value === 'nvidia' || value === 'qsv' || value === 'vaapi') {
      return value;
    }
    return 'cpu';
  }

  private getEncoderArgs(accelMode: HardwareAccelMode, bitrateKbps: number) {
    if (accelMode === 'nvidia') {
      const maxrate = this.getMaxrateKbps(bitrateKbps);
      return [
        '-c:v',
        'h264_nvenc',
        '-preset',
        process.env.VIDEO_NVENC_PRESET ?? 'p5',
        '-tune',
        'hq',
        '-cq',
        process.env.VIDEO_NVENC_CQ ?? '26',
        '-rc',
        'vbr_hq',
        '-b:v',
        '0',
        ...(maxrate
          ? [
              '-maxrate',
              `${maxrate}k`,
              '-bufsize',
              `${maxrate * 2}k`,
            ]
          : []),
        '-pix_fmt',
        'yuv420p',
      ];
    }

    if (accelMode === 'qsv') {
      const maxrate = this.getMaxrateKbps(bitrateKbps);
      return [
        '-c:v',
        'h264_qsv',
        '-preset',
        process.env.VIDEO_QSV_PRESET ?? 'veryfast',
        '-global_quality',
        process.env.VIDEO_QSV_QUALITY ?? '25',
        ...(maxrate
          ? [
              '-maxrate',
              `${maxrate}k`,
              '-bufsize',
              `${maxrate * 2}k`,
            ]
          : []),
      ];
    }

    if (accelMode === 'vaapi') {
      const maxrate = this.getMaxrateKbps(bitrateKbps);
      return [
        '-vaapi_device',
        process.env.VIDEO_VAAPI_DEVICE ?? '/dev/dri/renderD128',
        '-c:v',
        'h264_vaapi',
        '-qp',
        process.env.VIDEO_VAAPI_QP ?? '25',
        ...(maxrate
          ? [
              '-maxrate',
              `${maxrate}k`,
              '-bufsize',
              `${maxrate * 2}k`,
            ]
          : []),
      ];
    }

    const maxrate = this.getMaxrateKbps(bitrateKbps);
    return [
      '-c:v',
      'libx264',
      '-preset',
      process.env.VIDEO_CPU_PRESET ?? 'faster',
      '-crf',
      process.env.VIDEO_CPU_CRF ?? '24',
      ...(maxrate
        ? [
            '-maxrate',
            `${maxrate}k`,
            '-bufsize',
            `${maxrate * 2}k`,
          ]
        : []),
      '-pix_fmt',
      'yuv420p',
    ];
  }

  private getFilterArgs(accelMode: HardwareAccelMode, scaleArg: string) {
    if (accelMode === 'vaapi') {
      return ['-vf', `${scaleArg},format=nv12,hwupload`];
    }
    return ['-vf', scaleArg];
  }

  private getQualityProfiles(sourceWidth: number | null, sourceHeight: number | null) {
    const normalizedHeight = sourceHeight ?? 720;
    const normalizedWidth = sourceWidth ?? 1280;

    return QUALITY_PROFILES.filter((profile) => {
      const heightAllowed = profile.height <= normalizedHeight;
      const widthAllowed = profile.width <= normalizedWidth;
      return heightAllowed && widthAllowed;
    });
  }

  private getStorageProfile(): StorageProfile {
    const value = (process.env.VIDEO_STORAGE_PROFILE ?? 'balanced').trim().toLowerCase();
    return value === 'compact' ? 'compact' : 'balanced';
  }

  private tuneBitrateKbps(qualityLabel: string, bitrateKbps: number) {
    if (this.getStorageProfile() !== 'compact') {
      return Math.max(350, Math.round(bitrateKbps));
    }

    const normalizedLabel = qualityLabel.trim().toLowerCase();
    const compactMultipliers: Record<string, number> = {
      playback: 0.9,
      '360p': 0.92,
      '480p': 0.92,
      '720p': 0.95,
      '1080p': 0.98,
    };

    const multiplier = compactMultipliers[normalizedLabel] ?? 0.95;
    return Math.max(350, Math.round(bitrateKbps * multiplier));
  }

  private getMaxrateKbps(bitrateKbps: number) {
    const mode = (process.env.VIDEO_ENABLE_MAXRATE ?? 'false').trim().toLowerCase();
    if (mode !== 'true') {
      return null;
    }
    return Math.max(400, Math.round(bitrateKbps));
  }

  private getAudioBitrateKbps() {
    const raw = Number(process.env.VIDEO_AUDIO_BITRATE_KBPS ?? '128');
    return Number.isFinite(raw) && raw >= 48 ? raw : 128;
  }

  private getHlsSegmentDuration() {
    const raw = Number(process.env.VIDEO_HLS_SEGMENT_SECONDS ?? '6');
    return Number.isFinite(raw) && raw >= 2 ? raw : 6;
  }

  private shouldDeleteSourceAfterProcessing() {
    return (process.env.VIDEO_DELETE_SOURCE_AFTER_PROCESSING ?? 'true').trim().toLowerCase() === 'true';
  }

  private async cleanupSourceAfterProcessing(videoId: string, bucketName: string, sourceObjectKey: string) {
    try {
      await this.storageService.deleteObject(bucketName, sourceObjectKey);
      await this.prisma.videoFile.deleteMany({
        where: {
          videoId,
          isSource: true,
        },
      });
      await this.prisma.video.update({
        where: { id: videoId },
        data: {
          sourceObjectKey: null,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Could not delete source for video ${videoId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async failJob(jobId: string, videoId: string, message: string, attempts: number, previousStatus: string) {
    this.logger.error(`Job ${jobId} failed for video ${videoId}: ${message}`);
    await this.prisma.processingJob.update({
      where: { id: jobId },
      data: {
        status: attempts < 3 ? ProcessingJobStatus.RETRYING : ProcessingJobStatus.FAILED,
        lastError: message,
        payload: {
          progressPercent: 0,
          progressStage: attempts < 3 ? 'Повторная попытка обработки' : 'Обработка завершилась ошибкой',
          failedMessage: message,
        },
      },
    });

    await this.prisma.video.update({
      where: { id: videoId },
      data: {
        status: previousStatus === 'READY' || previousStatus === 'HIDDEN' ? previousStatus : 'FAILED',
      },
    });
  }

  private runProcess(command: string, args: string[], cwd: string) {
    return new Promise<void>((resolve, reject) => {
      const child = spawn(command, args, { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`${command} timed out after ${this.getProcessTimeoutMs()}ms`));
      }, this.getProcessTimeoutMs());

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });
      child.on('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.on('close', (code) => {
        clearTimeout(timeout);
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(stderr || `${command} exited with code ${code}`));
      });
    });
  }

  private runProcessCapture(command: string, args: string[], cwd: string) {
    return new Promise<string>((resolve, reject) => {
      const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`${command} timed out after ${this.getProcessTimeoutMs()}ms`));
      }, this.getProcessTimeoutMs());

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });
      child.on('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.on('close', (code) => {
        clearTimeout(timeout);
        if (code === 0) {
          resolve(stdout);
          return;
        }
        reject(new Error(stderr || `${command} exited with code ${code}`));
      });
    });
  }

  private getProcessTimeoutMs() {
    const minutes = Number(process.env.PROCESSING_COMMAND_TIMEOUT_MINUTES ?? 90);
    return Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 90 * 60_000;
  }

  private async updateJobProgress(jobId: string, progressPercent: number, progressStage: string) {
    const current = await this.prisma.processingJob.findUnique({
      where: { id: jobId },
      select: { payload: true },
    });

    await this.prisma.processingJob.update({
      where: { id: jobId },
      data: {
        payload: {
          ...(typeof current?.payload === 'object' && current.payload ? (current.payload as object) : {}),
          progressPercent,
          progressStage,
        },
      },
    });
  }
}
