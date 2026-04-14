import { Body, Controller, Get, Headers, Post, UseGuards } from '@nestjs/common';
import { AnalyticsService } from '../analytics.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { RecordPrerollEventDto } from '../dto';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Post('preroll-event')
  recordPrerollEvent(
    @Body() dto: RecordPrerollEventDto,
    @Headers('x-forwarded-for') forwardedFor?: string,
    @Headers('x-real-ip') realIp?: string,
    @Headers('referer') referrer?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const ipAddress = forwardedFor?.split(',')[0]?.trim() || realIp;
    return this.analyticsService.recordPrerollEvent(dto, {
      ipAddress,
      referrer,
      userAgent,
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('overview')
  @Roles(...ROLE_GROUPS.moderator)
  @Permissions(PERMISSIONS.analyticsRead)
  overview() {
    return this.analyticsService.overview();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('top-videos')
  @Roles(...ROLE_GROUPS.moderator)
  @Permissions(PERMISSIONS.analyticsRead)
  topVideos() {
    return this.analyticsService.topVideos();
  }
}
