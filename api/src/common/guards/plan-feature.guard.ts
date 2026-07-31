import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { currentTenant } from 'src/common/tenant-context';
import {
  PLAN_FEATURE_KEY,
  type PlanFeature,
} from 'src/common/decorators/plan-feature.decorator';
import { PLAN_LIMITS } from 'src/modules/tenants/plans';
import type { TenantPlan } from 'src/modules/tenants/schemas/tenant.schema';

@Injectable()
export class PlanFeatureGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const feature = this.reflector.getAllAndOverride<PlanFeature | undefined>(
      PLAN_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!feature) return true;

    const request = context.switchToHttp().getRequest<{ user?: { role?: string } }>();
    if (request.user?.role === 'superadmin') return true;

    const plan = (currentTenant()?.plan ?? 'free') as TenantPlan;
    if (PLAN_LIMITS[plan]?.[feature] === true) return true;

    throw new ForbiddenException({
      code: 'PLAN_UPGRADE_REQUIRED',
      message: 'Este recurso não está incluído no seu plano atual.',
      feature,
    });
  }
}
