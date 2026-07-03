import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { runWithTenant } from 'src/common/tenant-context';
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

  async use(req: Request, _res: Response, next: NextFunction): Promise<void> {
    const host =
      (req.headers['x-tenant-host'] as string | undefined) ?? req.headers.host ?? '';

    const tenant = await this.tenants.resolveByHost(host);
    if (!tenant) return next();

    if (tenant.status === 'suspended') {
      throw new ForbiddenException('Esta loja está temporariamente suspensa.');
    }

    runWithTenant(
      {
        tenantId: tenant.id as string,
        slug: tenant.slug,
        name: tenant.name,
        plan: tenant.plan,
      },
      () => next(),
    );
  }
}
