import { Body, Controller, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { UploadsService } from '../uploads.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { AuthUser } from '../types';
import { CreateUploadSessionDto } from '../dto';
import { Request } from 'express';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';

@Controller('uploads')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLE_GROUPS.uploader)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('sessions')
  @Permissions(PERMISSIONS.uploadsCreate)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateUploadSessionDto) {
    return this.uploadsService.createSession(user, dto);
  }

  @Put('sessions/:id/file')
  @Permissions(PERMISSIONS.uploadsBinary)
  uploadFile(@CurrentUser() user: AuthUser, @Param('id') id: string, @Req() req: Request) {
    const contentType = req.headers['content-type'];
    const contentLengthHeader = req.headers['content-length'];
    const contentLength = typeof contentLengthHeader === 'string' ? Number(contentLengthHeader) : undefined;

    return this.uploadsService.uploadBinary(
      user,
      id,
      req,
      typeof contentType === 'string' ? contentType : undefined,
      Number.isFinite(contentLength) ? contentLength : undefined,
    );
  }

  @Patch('sessions/:id/complete')
  @Permissions(PERMISSIONS.uploadsComplete)
  complete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.uploadsService.completeSession(user, id);
  }
}
