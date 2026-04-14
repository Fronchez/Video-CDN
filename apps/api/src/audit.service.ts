import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { AuthUser } from './types';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    actor?: AuthUser;
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: unknown;
    ipAddress?: string;
    userAgent?: string;
  }) {
    await this.prisma.auditLog.create({
      data: {
        userId: params.actor?.id,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata as object | undefined,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
  }

  async logAccessDenied(params: {
    actor?: AuthUser;
    path: string;
    method: string;
    requiredRoles?: string[];
    requiredPermissions?: string[];
    ipAddress?: string;
    userAgent?: string;
  }) {
    await this.log({
      actor: params.actor,
      action: 'authz.denied',
      entityType: 'Access',
      entityId: params.path,
      metadata: {
        method: params.method,
        path: params.path,
        requiredRoles: params.requiredRoles ?? [],
        requiredPermissions: params.requiredPermissions ?? [],
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });
  }
}
