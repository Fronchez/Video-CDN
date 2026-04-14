import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ImportsService } from '../imports.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { AuthUser } from '../types';
import { BulkImportRequestDto, WatchFolderImportDto } from '../dto';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';

@Controller('imports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLE_GROUPS.uploader)
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post('manifest')
  @Permissions(PERMISSIONS.importsRun)
  importManifest(@CurrentUser() user: AuthUser, @Body() dto: BulkImportRequestDto) {
    return this.importsService.importManifest(user, dto);
  }

  @Get('watch-folder/preview')
  @Permissions(PERMISSIONS.importsPreview)
  previewWatchFolder() {
    return this.importsService.previewWatchFolder();
  }

  @Post('watch-folder/run')
  @Permissions(PERMISSIONS.importsRun)
  importWatchFolder(@CurrentUser() user: AuthUser, @Body() dto: WatchFolderImportDto) {
    return this.importsService.importWatchFolder(user, dto);
  }
}
