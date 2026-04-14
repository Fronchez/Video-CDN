import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { VideosService } from '../videos.service';
import { CurrentUser } from '../decorators/current-user.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../guards/optional-jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { AuthUser } from '../types';
import { CreateSeriesDto, ResolveVideoMetadataDto, UpdateEmbedDto, UpsertVideoDto } from '../dto';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';
import { Request, Response } from 'express';
import { StorageService } from '../storage.service';

@Controller('videos')
export class VideosController {
  constructor(
    private readonly videosService: VideosService,
    private readonly storageService: StorageService,
  ) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  list(
    @CurrentUser() user: AuthUser | undefined,
    @Query('category') category?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('ownerId') ownerId?: string,
    @Query('blockedOnly') blockedOnly?: string,
    @Query('seriesOnly') seriesOnly?: string,
    @Query('includeEpisodes') includeEpisodes?: string,
  ) {
    return this.videosService.list(
      {
        category,
        search,
        status,
        ownerId,
        blockedOnly: blockedOnly === 'true',
        seriesOnly: seriesOnly === 'true',
        includeEpisodes: includeEpisodes === 'true',
      },
      user,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosReadOwn)
  @Get(':id/screenshots')
  getScreenshots(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.videosService.getTimelineScreenshots(user, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosReadOwn)
  @Get(':id/screenshots/:fileName')
  async getScreenshot(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('fileName') fileName: string,
    @Res() res: Response,
  ) {
    const asset = await this.videosService.getTimelineScreenshotAsset(user, id, decodeURIComponent(fileName));
    const stream = await this.storageService.getObjectStream(asset.bucketName, asset.objectKey);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (stream.contentLength !== undefined) {
      res.setHeader('Content-Length', String(stream.contentLength));
    }
    stream.body.pipe(res);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':publicId')
  getByPublicId(@Param('publicId') publicId: string, @CurrentUser() user?: AuthUser) {
    return this.videosService.getByPublicId(publicId, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosCreate)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: UpsertVideoDto) {
    return this.videosService.create(user, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosCreate)
  @Post('series')
  createSeries(@CurrentUser() user: AuthUser, @Body() dto: CreateSeriesDto) {
    return this.videosService.createSeries(user, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosMetadataResolve)
  @Post('metadata/resolve')
  resolveMetadata(@CurrentUser() user: AuthUser, @Body() dto: ResolveVideoMetadataDto) {
    return this.videosService.resolveMetadata(user, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosMetadataProvidersRead)
  @Get('metadata/providers')
  getMetadataProviders(@CurrentUser() user: AuthUser) {
    return this.videosService.getMetadataProviders(user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosUpdate)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: Partial<UpsertVideoDto>) {
    return this.videosService.update(user, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosUpdate)
  @Put(':id/poster')
  uploadPoster(@CurrentUser() user: AuthUser, @Param('id') id: string, @Req() req: Request) {
    const contentType = req.headers['content-type'];
    const contentLengthHeader = req.headers['content-length'];
    const contentLength = typeof contentLengthHeader === 'string' ? Number(contentLengthHeader) : undefined;

    return this.videosService.uploadPoster(
      user,
      id,
      req,
      typeof contentType === 'string' ? contentType : undefined,
      Number.isFinite(contentLength) ? contentLength : undefined,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosReadOwn)
  @Get(':id/poster')
  async getPoster(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const asset = await this.videosService.getPosterAsset(user, id);
    const stream = await this.storageService.getObjectStream(asset.bucketName, asset.objectKey);
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Accept-Ranges', stream.acceptRanges);
    if (stream.contentLength !== undefined) {
      res.setHeader('Content-Length', String(stream.contentLength));
    }
    stream.body.pipe(res);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosImportMetadata)
  @Post(':id/import-metadata')
  importMetadata(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ResolveVideoMetadataDto) {
    return this.videosService.importMetadata(user, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch(':id/moderate')
  @Roles(...ROLE_GROUPS.moderator)
  @Permissions(PERMISSIONS.videosModerate)
  moderate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { status: 'READY' | 'BLOCKED' | 'HIDDEN'; moderationNotes?: string },
  ) {
    return this.videosService.moderate(user, id, body.status, body.moderationNotes);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLE_GROUPS.uploader)
  @Permissions(PERMISSIONS.videosEmbedUpdate)
  @Patch(':id/embed')
  updateEmbed(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateEmbedDto) {
    return this.videosService.updateEmbed(user, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Delete(':id')
  @Roles(...ROLE_GROUPS.moderator)
  @Permissions(PERMISSIONS.videosDeleteSoft)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.videosService.softDelete(user, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Delete(':id/permanent')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.videosDeleteHard)
  hardDelete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.videosService.hardDelete(user, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Patch(':id/restore')
  @Roles(...ROLE_GROUPS.admin)
  @Permissions(PERMISSIONS.videosRestore)
  restore(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.videosService.restore(user, id);
  }
}
