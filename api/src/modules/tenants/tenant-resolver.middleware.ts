import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { ObservedRequest } from 'src/common/middleware/request-context.middleware';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { TenantsService } from './tenants.service';

/**
 * Abre o contexto de tenant para a request inteira, resolvendo o host enviado
 * pelo BFF do Next (`x-tenant-host`) ou, na falta dele, o próprio `Host`.
 *
 * Quando o host não corresponde a nenhuma loja, a request segue SEM contexto:
 * rotas de plataforma (signup, superadmin, health, webhooks) funcionam
 * normalmente e qualquer query tenant-escopada falha alto (fail-fast) em vez
 * de vazar dados.
 */
@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  constructor(private readonly tenants: TenantsService) {}

  async use(
    req: Request & ObservedRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    // Liveness precisa continuar respondendo mesmo quando o Mongo está fora.
    // Readiness faz o ping explicitamente no próprio controller.
    // Dependendo do ponto do pipeline do Express, `req.path` pode chegar com
    // ou sem o prefixo global `/api/v1`. Readiness jamais pode depender do
    // status do tenant resolvido pelo Host do próprio container.
    const requestPath = (req.originalUrl || req.url || req.path).split('?')[0];
    if (/\/health(?:\/(?:live|ready))?\/?$/.test(requestPath)) {
      return next();
    }

    const host =
      (req.headers['x-tenant-host'] as string | undefined) ?? req.headers.host ?? '';

    const tenant = await this.tenants.resolveByHost(host);
    if (!tenant) return next();

    req.tenantSlug = tenant.slug;
    req.tenantPlan = tenant.effectivePlan;

    if (tenant.status === 'suspended') {
      // O plano de controle continua acessível. Os guards ainda exigem
      // `superadmin` nas rotas globais; manter o contexto aqui permite que o
      // login tenant-scoped identifique tanto o superadmin quanto a equipe.
      const controlPlaneRoute =
        /\/auth\/admin\/(?:login|verify-otp|revoke-sessions|impersonate(?:\/|$))/.test(requestPath) ||
        /\/tenants(?:\/[a-f\d]{24}(?:\/.*)?|\/?)$/i.test(requestPath) ||
        /\/showcase(?:\/|$)/.test(requestPath);
      if (controlPlaneRoute) {
        return runWithTenant(tenantStoreOf(tenant), () => next());
      }
      throw new ForbiddenException('Esta loja está temporariamente suspensa.');
    }

    runWithTenant(tenantStoreOf(tenant), () => next());
  }
}
