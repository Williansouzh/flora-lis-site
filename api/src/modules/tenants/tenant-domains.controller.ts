import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Ip,
  NotFoundException,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import type { AuthenticatedUser } from 'src/common/roles';
import { currentTenant } from 'src/common/tenant-context';
import { AuditService } from '../audit/audit.service';
import { CustomDomainService } from './custom-domain.service';
import { RequestDomainDto } from './dto/update-tenant.dto';
import type { TenantDocument } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';

/**
 * Boundary HTTP de domínios da loja e sincronização TLS da plataforma.
 *
 * O nome runtime continua `TenantsController` para preservar os operationIds
 * `Tenants_*` publicados no OpenAPI durante a extração do controller legado.
 */
@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly domains: CustomDomainService,
    private readonly audit: AuditService,
  ) {}

  /** Instruções de DNS do domínio atual (ou vazio se não há domínio). */
  @Get('me/domain')
  @Roles('master')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Estado e instruções de DNS do domínio próprio.' })
  async domainStatus() {
    const tenant = await this.requireCurrentTenant();
    if (!tenant.customDomain) return { domain: null };
    return this.domains.instructionsFor(tenant);
  }

  /** Reivindica um domínio: devolve o TXT a publicar. Ainda NÃO roteia. */
  @Post('me/domain')
  @Roles('master')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Solicita um domínio próprio e retorna o DNS a configurar.',
  })
  async requestDomain(
    @Body() dto: RequestDomainDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const tenant = await this.requireCurrentTenant();
    this.assertCustomDomainAllowed(tenant);
    const result = await this.domains.request(tenant, dto.domain);
    await this.audit.record({
      action: 'domain.changed',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: `Domínio próprio solicitado: ${result.domain}`,
      changedFields: ['customDomain'],
    });
    return result;
  }

  /** Consulta o DNS e conclui a verificação de posse. */
  @Post('me/domain/verify')
  @Roles('master')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verifica o registro TXT e ativa o domínio próprio.' })
  async verifyDomain(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    const tenant = await this.requireCurrentTenant();
    this.assertCustomDomainAllowed(tenant);
    const result = await this.domains.verify(tenant);
    await this.audit.record({
      action: 'domain.changed',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: `Domínio próprio verificado: ${result.domain}`,
      changedFields: ['customDomainStatus'],
    });
    return result;
  }

  @Delete('me/domain')
  @Roles('master')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove o domínio próprio da loja.' })
  async removeDomain(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    const tenant = await this.requireCurrentTenant();
    await this.domains.remove(tenant);
    await this.audit.record({
      action: 'domain.changed',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: 'Domínio próprio removido',
      changedFields: ['customDomain'],
    });
  }

  /**
   * Consultado pelo Caddy antes de emitir um certificado sob demanda: 200
   * para hosts que servem a plataforma ou uma loja, 404 para o resto. O
   * nginx só expõe esta rota à rede interna do proxy.
   */
  @Get('tls-allowed')
  @Public()
  @ApiOperation({ summary: 'Diz se um host pode receber certificado TLS.' })
  async tlsAllowed(@Query('domain') domain?: string) {
    if (!(await this.tenants.isServedHost(domain ?? ''))) {
      throw new NotFoundException('Host não atendido pela plataforma.');
    }
    return { allowed: true };
  }

  /** Domínios verificados consumidos pelo sincronizador TLS da plataforma. */
  @Get('custom-domains')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Domínios próprios verificados (emissor de TLS).' })
  async listCustomDomains(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 100;
    const { items, total } =
      await this.tenants.listVerifiedCustomDomainsPaginated(page, limit);
    return {
      domains: items.map((tenant) => ({
        domain: tenant.customDomain,
        slug: tenant.slug,
        verifiedAt: tenant.customDomainVerifiedAt,
      })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  private assertCustomDomainAllowed(tenant: TenantDocument): void {
    if (!this.tenants.limitsFor(tenant.effectivePlan).allowCustomDomain) {
      throw new ForbiddenException(
        'Domínio próprio é exclusivo do plano Profissional.',
      );
    }
  }

  private async requireCurrentTenant(): Promise<TenantDocument> {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return tenant;
  }
}
