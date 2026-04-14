import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { RecordPrerollEventDto } from './dto';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async recordView(videoId: string, data: { ipAddress?: string; referrer?: string; userAgent?: string }) {
    return this.prisma.videoView.create({
      data: {
        videoId,
        ipAddress: data.ipAddress,
        referrer: data.referrer,
        userAgent: data.userAgent,
        deviceType: /mobile/i.test(data.userAgent ?? '') ? 'mobile' : 'desktop',
      },
    });
  }

  async overview() {
    const [videos, users, views, storageBuckets, recentErrors, uploads, moderators] = await Promise.all([
      this.prisma.video.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.videoView.count(),
      this.prisma.storageBucket.findMany(),
      this.prisma.processingJob.findMany({ where: { status: 'FAILED' }, take: 5, orderBy: { updatedAt: 'desc' } }),
      this.prisma.video.findMany({ take: 5, orderBy: { createdAt: 'desc' }, include: { owner: true } }),
      this.prisma.auditLog.findMany({
        where: { action: { startsWith: 'moderation.' } },
        take: 10,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      stats: {
        videos,
        users,
        views,
        storageBuckets: storageBuckets.length,
      },
      recentErrors,
      recentUploads: uploads,
      moderatorActions: moderators,
    };
  }

  topVideos() {
    return this.prisma.video.findMany({
      include: { _count: { select: { views: true } }, owner: true },
      take: 10,
      orderBy: { views: { _count: 'desc' } },
    });
  }

  async recordPrerollEvent(
    dto: RecordPrerollEventDto,
    meta: { ipAddress?: string; referrer?: string; userAgent?: string },
  ) {
    const video = await this.prisma.video.findFirst({
      where: {
        OR: [{ publicId: dto.publicId }, { slug: dto.publicId }],
      },
      select: { id: true },
    });

    if (!video) {
      return { ok: false };
    }

    await this.prisma.prerollEvent.create({
      data: {
        videoId: video.id,
        adSlot: dto.adSlot,
        eventType: dto.eventType,
        visitorKey: dto.visitorKey,
        ipAddress: meta.ipAddress,
        referrer: meta.referrer,
        site: dto.site,
        userAgent: meta.userAgent,
      },
    });

    return { ok: true };
  }
}
