import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';

@Injectable()
export class CdnService {
  private readonly selectionCache = new Map<string, { expiresAt: number; value: any }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async listNodes() {
    return this.prisma.cDNNode.findMany({
      include: { storageBucket: true, healthLogs: { take: 5, orderBy: { createdAt: 'desc' } } },
      orderBy: [{ priority: 'asc' }, { weight: 'desc' }],
    });
  }

  async selectNodeForVideo(videoId: string) {
    const cached = this.selectionCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const nodes = await this.prisma.cDNNode.findMany({
      where: { status: { in: ['ACTIVE', 'DEGRADED'] } },
      include: { storageBucket: true },
      orderBy: [{ priority: 'asc' }, { weight: 'desc' }],
    });
    const video = await this.prisma.video.findUnique({
      where: { id: videoId },
      include: { variants: { include: { storageBucket: true } }, originBucket: true, files: { include: { storageBucket: true } } },
    });
    if (!video) {
      return null;
    }
    const chosenNode = nodes[0] ?? null;
    const mediaBase = process.env.MEDIA_PUBLIC_URL ?? process.env.API_PUBLIC_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`;
    const variants = (
      await Promise.all(
        video.variants.map(async (variant) => {
          const bucketName = variant.storageBucket?.bucketName ?? video.originBucket?.bucketName ?? process.env.S3_BUCKET_ORIGIN ?? '';
          const objectKey =
            variant.manifestType === 'HLS'
              ? variant.playlistPath
              : variant.playlistPath;
          const exists = bucketName ? await this.storageService.objectExists(bucketName, objectKey) : false;

          if (!exists) {
            return null;
          }

          return {
            label: variant.label,
            width: variant.width,
            height: variant.height,
            bitrateKbps: variant.bitrateKbps,
            manifestType: variant.manifestType,
            url:
              variant.manifestType === 'HLS'
                ? `${mediaBase}/player/${video.publicId}/hls/${encodeURIComponent(variant.label)}.m3u8`
                : await this.storageService.getSignedDownloadUrl(bucketName, objectKey, 3600),
          };
        }),
      )
    ).filter(
      (
        variant,
      ): variant is { label: string; width: number; height: number; bitrateKbps: number; manifestType: string; url: string } =>
        Boolean(variant),
    );

    const playbackFiles = video.files
      .filter((file) => !file.isSource && file.mimeType === 'video/mp4')
      .sort((left, right) => right.objectKey.localeCompare(left.objectKey));
    const playbackFile = playbackFiles[0] ?? null;

    const playbackObjectKey = playbackFile?.objectKey ?? video.sourceObjectKey ?? '';
    const playbackBucketName = playbackFile?.storageBucket.bucketName ?? video.originBucket?.bucketName ?? '';
    const fallbackExists =
      Boolean(playbackBucketName) &&
      Boolean(playbackObjectKey) &&
      (await this.storageService.objectExists(playbackBucketName, playbackObjectKey));

    const result = {
      node: chosenNode,
      variants,
      hlsMaster: variants.some((variant) => variant.manifestType === 'HLS')
        ? `${mediaBase}/player/${video.publicId}/hls/master.m3u8`
        : null,
      fallbackOrigin: fallbackExists
        ? await this.storageService.getSignedDownloadUrl(playbackBucketName, playbackObjectKey, 3600)
        : null,
    };

    this.selectionCache.set(videoId, {
      expiresAt: Date.now() + 30_000,
      value: result,
    });

    return result;
  }
}
