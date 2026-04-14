import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { AnalyticsService } from '../analytics.service';
import { PrismaService } from '../prisma.service';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLE_GROUPS.moderator)
@Permissions(PERMISSIONS.adminDashboardRead)
export class AdminController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('dashboard')
  async dashboard() {
    const overview = await this.analyticsService.overview();
    const storageUsage = await this.prisma.video.aggregate({ _sum: { fileSizeBytes: true } });
    const activeViews = await this.prisma.videoView.count({
      where: { createdAt: { gt: new Date(Date.now() - 5 * 60 * 1000) } },
    });
    const storageUsageBytes = storageUsage._sum.fileSizeBytes ?? BigInt(0);
    const storageUsageNumber = Number(storageUsageBytes);
    const storageGb = Number((storageUsageNumber / 1024 / 1024 / 1024).toFixed(2));
    const storageMb = Number((storageUsageNumber / 1024 / 1024).toFixed(1));

    return {
      ...overview,
      stats: {
        ...overview.stats,
        storageUsageBytes,
        storageGb,
        storageUsageLabel: storageGb >= 1 ? `${storageGb} ГБ` : `${storageMb} МБ`,
        activeViews,
      },
    };
  }

  @Get('access-denied')
  async accessDenied() {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        action: 'authz.denied',
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 50,
      include: {
        user: true,
      },
    });

    return logs.map((log) => ({
      id: log.id,
      createdAt: log.createdAt,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      metadata: log.metadata,
      actor: log.user
        ? {
            id: log.user.id,
            email: log.user.email,
            name: log.user.name,
          }
        : null,
    }));
  }
}
