import { Controller, Get, UseGuards } from '@nestjs/common';
import { CdnService } from '../cdn.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { PERMISSIONS, ROLE_GROUPS } from '../authz';

@Controller('cdn')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLE_GROUPS.admin)
@Permissions(PERMISSIONS.cdnRead)
export class CdnController {
  constructor(private readonly cdnService: CdnService) {}

  @Get('nodes')
  nodes() {
    return this.cdnService.listNodes();
  }
}
