import { Controller, Get, Headers, Param, Query, Res } from '@nestjs/common';
import { PlayerService } from '../player.service';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { AuthUser } from '../types';
import { Response } from 'express';
import { StorageService } from '../storage.service';

@Controller()
export class PlayerController {
  constructor(
    private readonly playerService: PlayerService,
    private readonly storageService: StorageService,
  ) {}

  @Get('player/:publicId')
  getConfig(
    @Param('publicId') publicId: string,
    @Query('password') password?: string,
    @Query('jwt') jwt?: string,
    @Query('site') site?: string,
    @Headers('host') host?: string,
    @Headers('referer') referrer?: string,
    @Headers('cf-ipcountry') cfCountry?: string,
    @Headers('x-geo-country') geoCountry?: string,
    @Headers('x-country-code') countryCode?: string,
  ) {
    return this.playerService.getConfig(publicId, {
      host,
      referrer,
      password,
      jwt,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
  }

  @Get('embed/:publicId')
  getEmbedConfig(
    @Param('publicId') publicId: string,
    @Query('site') site?: string,
    @Headers('host') host?: string,
    @Headers('referer') referrer?: string,
    @Headers('cf-ipcountry') cfCountry?: string,
    @Headers('x-geo-country') geoCountry?: string,
    @Headers('x-country-code') countryCode?: string,
  ) {
    return this.playerService.getConfig(publicId, {
      host,
      referrer,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
  }

  @Get('player/:publicId/hls/master.m3u8')
  async getHlsMaster(
    @Param('publicId') publicId: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const body = await this.playerService.getHlsMasterPlaylist(publicId, {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=30, stale-while-revalidate=30');
    res.send(body);
  }

  @Get('player/:publicId/hls/:label.m3u8')
  async getHlsVariant(
    @Param('publicId') publicId: string,
    @Param('label') label: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const body = await this.playerService.getHlsVariantPlaylist(publicId, label, {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=30, stale-while-revalidate=30');
    res.send(body);
  }

  @Get('player-assets/:publicId/poster')
  async getPosterAsset(
    @Param('publicId') publicId: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const assetFile = await this.playerService.getPosterAsset(publicId, {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=600');
    return this.streamAsset(res, assetFile.bucketName, assetFile.objectKey, undefined, assetFile.contentType);
  }

  @Get('player-assets/:publicId/timeline/:fileName')
  async getTimelineAsset(
    @Param('publicId') publicId: string,
    @Param('fileName') fileName: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const assetFile = await this.playerService.getTimelineAsset(publicId, decodeURIComponent(fileName), {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=600');
    return this.streamAsset(res, assetFile.bucketName, assetFile.objectKey, undefined, assetFile.contentType);
  }

  @Get('player-assets/:publicId/mp4/:label')
  async getMp4Asset(
    @Param('publicId') publicId: string,
    @Param('label') label: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('range') range: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const assetFile = await this.playerService.getMp4Asset(publicId, decodeURIComponent(label), {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Cache-Control', range ? 'private, max-age=0, no-cache' : 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=600');
    return this.streamAsset(res, assetFile.bucketName, assetFile.objectKey, range, assetFile.contentType);
  }

  @Get('player-assets/:publicId/source')
  async getFallbackSourceAsset(
    @Param('publicId') publicId: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('range') range: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const assetFile = await this.playerService.getFallbackSourceAsset(publicId, {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Cache-Control', range ? 'private, max-age=0, no-cache' : 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=300');
    return this.streamAsset(res, assetFile.bucketName, assetFile.objectKey, range, assetFile.contentType);
  }

  @Get('player-assets/:publicId/hls/:label/:fileName')
  async getHlsSegmentAsset(
    @Param('publicId') publicId: string,
    @Param('label') label: string,
    @Param('fileName') fileName: string,
    @Query('password') password: string | undefined,
    @Query('jwt') jwt: string | undefined,
    @Query('asset') assetToken: string | undefined,
    @Query('site') site: string | undefined,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('cf-ipcountry') cfCountry: string | undefined,
    @Headers('x-geo-country') geoCountry: string | undefined,
    @Headers('x-country-code') countryCode: string | undefined,
    @Res() res: Response,
  ) {
    const assetFile = await this.playerService.getHlsSegmentAsset(publicId, decodeURIComponent(label), decodeURIComponent(fileName), {
      host,
      referrer,
      password,
      jwt,
      asset: assetToken,
      site,
      country: cfCountry ?? geoCountry ?? countryCode,
    });
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=600');
    return this.streamAsset(res, assetFile.bucketName, assetFile.objectKey, undefined, assetFile.contentType);
  }

  @UseGuards(JwtAuthGuard)
  @Get('player/:publicId/preview')
  getPreview(@Param('publicId') publicId: string, @CurrentUser() actor: AuthUser) {
    return this.playerService.getPreview(publicId, actor);
  }

  private async streamAsset(
    res: Response,
    bucketName: string,
    objectKey: string,
    range?: string,
    fallbackContentType?: string,
  ) {
    const asset = await this.storageService.getObjectStream(bucketName, objectKey, range);
    res.setHeader('Content-Type', fallbackContentType ?? asset.contentType);
    res.setHeader('Accept-Ranges', asset.acceptRanges);
    if (asset.contentLength !== undefined) {
      res.setHeader('Content-Length', String(asset.contentLength));
    }
    if (asset.contentRange) {
      res.status(206);
      res.setHeader('Content-Range', asset.contentRange);
    }
    asset.body.pipe(res);
  }
}
