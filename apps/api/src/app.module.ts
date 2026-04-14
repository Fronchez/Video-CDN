import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { AuthService } from './auth.service';
import { UsersService } from './users.service';
import { VideosService } from './videos.service';
import { CategoriesService } from './categories.service';
import { PlayerService } from './player.service';
import { AnalyticsService } from './analytics.service';
import { CdnService } from './cdn.service';
import { SettingsService } from './settings.service';
import { UploadsService } from './uploads.service';
import { AuthController } from './controllers/auth.controller';
import { UsersController } from './controllers/users.controller';
import { VideosController } from './controllers/videos.controller';
import { CategoriesController } from './controllers/categories.controller';
import { PlayerController } from './controllers/player.controller';
import { AnalyticsController } from './controllers/analytics.controller';
import { AdminController } from './controllers/admin.controller';
import { CdnController } from './controllers/cdn.controller';
import { SettingsController } from './controllers/settings.controller';
import { UploadsController } from './controllers/uploads.controller';
import { ImportsController } from './controllers/imports.controller';
import { KodikCompatController } from './controllers/kodik-compat.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from './guards/optional-jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { MetricsService } from './metrics.service';
import { AuditService } from './audit.service';
import { StorageService } from './storage.service';
import { ProcessingService } from './processing.service';
import { VideoMetadataService } from './video-metadata.service';
import { VideoMetadataSyncService } from './video-metadata-sync.service';
import { ImportsService } from './imports.service';
import { KodikCompatService } from './kodik-compat.service';
import { parseNumber } from './runtime-config';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env.example'] }),
    JwtModule.register({}),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: parseNumber(process.env.THROTTLE_TTL_MS, 60_000),
        limit: parseNumber(process.env.THROTTLE_LIMIT, 120),
      },
    ]),
  ],
  controllers: [
    AppController,
    AuthController,
    UsersController,
    VideosController,
    CategoriesController,
    PlayerController,
    AnalyticsController,
    AdminController,
    CdnController,
    SettingsController,
    UploadsController,
    ImportsController,
    KodikCompatController,
  ],
  providers: [
    AppService,
    PrismaService,
    AuthService,
    UsersService,
    VideosService,
    CategoriesService,
    PlayerService,
    AnalyticsService,
    CdnService,
    SettingsService,
    UploadsService,
    ThrottlerGuard,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    RolesGuard,
    MetricsService,
    AuditService,
    StorageService,
    ProcessingService,
    VideoMetadataService,
    VideoMetadataSyncService,
    ImportsService,
    KodikCompatService,
  ],
  exports: [PrismaService, JwtAuthGuard, OptionalJwtAuthGuard, RolesGuard, AuthService],
})
export class AppModule {}
