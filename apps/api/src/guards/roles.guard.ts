import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { hasPermission } from '../authz';
import { AuditService } from '../audit.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if ((!requiredRoles || requiredRoles.length === 0) && (!requiredPermissions || requiredPermissions.length === 0)) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const { user } = request;
    const passesRoles = !requiredRoles || requiredRoles.length === 0 ? true : requiredRoles.some((role) => user?.roles?.includes(role));
    const passesPermissions =
      !requiredPermissions || requiredPermissions.length === 0
        ? true
        : requiredPermissions.every((permission) => hasPermission(user?.permissions ?? [], permission));

    const allowed = passesRoles && passesPermissions;

    if (!allowed) {
      const forwardedFor = request.headers['x-forwarded-for'];
      const ipAddress =
        (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : undefined) ??
        request.headers['x-real-ip'] ??
        request.ip;
      await this.auditService.logAccessDenied({
        actor: user,
        method: request.method,
        path: request.originalUrl ?? request.url,
        requiredRoles,
        requiredPermissions,
        ipAddress: typeof ipAddress === 'string' ? ipAddress : undefined,
        userAgent: typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined,
      });
    }

    return allowed;
  }
}
