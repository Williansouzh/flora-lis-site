import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Ip,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { AuditService } from '../audit/audit.service';
import { currentTenant, runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { UsersService } from '../users/users.service';
import { ProductsRepository } from '../products/products.repository';
import { SignupTenantDto } from './dto/signup-tenant.dto';
import {
  RequestDomainDto,
  ResetUserPasswordDto,
  StoreProfileDto,
  UpdateMyTenantDto,
  UpdateTenantDto,
} from './dto/update-tenant.dto';
import { ConfigService } from '@nestjs/config';
import { MailService } from '../mail/mail.service';
import { AiCopyService } from './ai-copy.service';
import { PlanReconciliationService } from './plan-reconciliation.service';
import { GoLiveService } from './go-live.service';
import { PLAN_LABELS } from './plans';
import { TRIAL_DAYS, type TenantDocument } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';
import { CustomDomainService } from './custom-domain.service';
import { TenantPurgeService } from './tenant-purge.service';

@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
    private readonly products: ProductsRepository,
    private readonly domains: CustomDomainService,
    private readonly purge: TenantPurgeService,
    private readonly audit: AuditService,
    private readonly ai: AiCopyService,
    private readonly reconciliation: PlanReconciliationService,
    private readonly goLive: GoLiveService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /** Cria uma nova loja + admin master. Endpoint público da plataforma. */
  @Post('signup')
  @Public()
  @HttpCode(201)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Cadastro de nova loja (tenant) na plataforma.' })
  async signup(@Body() dto: SignupTenantDto) {
    const tenant = await this.tenants.create({
      name: dto.storeName,
      slug: dto.slug,
      referralCode: dto.referralCode,
    });

    // O AdminUser é tenant-escopado: cria dentro do contexto da nova loja.
    // Se a criação do admin falhar, remove o tenant — uma loja sem nenhum
    // acesso seria um beco sem saída (e o slug ficaria bloqueado).
    try {
      const passwordHash = await bcrypt.hash(dto.password, 10);
      await runWithTenant(tenantStoreOf(tenant), () =>
        this.users.create({
          name: dto.adminName,
          email: dto.email.toLowerCase().trim(),
          passwordHash,
          role: 'master',
        }),
      );
    } catch (err) {
      await this.tenants.remove(tenant.id as string);
      throw err;
    }

    /*
     * Teste gratuito do Profissional. Concedido DEPOIS de o admin existir: se
     * a criação do usuário falhar, o tenant é removido e o trial não chega a
     * ser contado. `plan` continua 'free' — quem enxerga o trial é o virtual
     * `effectivePlan`, então nada no billing precisa saber deste caso.
     */
    await this.tenants.startTrial(tenant.id as string, TRIAL_DAYS);

    // Boas-vindas com o caminho para o wizard de configuração (não bloqueia o
    // cadastro se o SMTP não estiver configurado ou falhar).
    const platformDomain = this.config.get<string>('platformDomain') ?? 'floraelis.com.br';
    await this.mail.sendWelcome(dto.email.toLowerCase().trim(), {
      name: dto.adminName,
      storeName: dto.storeName,
      setupUrl: `https://${tenant.slug}.${platformDomain}/admin/comecar`,
    });

    // Personalidade escolhida na landing semeia o perfil, para o wizard de
    // onboarding já abrir com o preset sugerido (o onboarding continua pendente).
    if (dto.personality) {
      await this.tenants.update(tenant.id as string, {
        profile: {
          personality: dto.personality,
          occasions: [],
          goal: null,
          region: '',
        },
      });
    }

    const withTrial =
      (await this.tenants.findById(tenant.id as string)) ?? tenant;

    return { tenant: this.toSafeTenant(withTrial) };
  }

  /** Dados públicos da loja atual — o storefront exibe nome/status. */
  @Get('current')
  @Public()
  @ApiOperation({ summary: 'Dados públicos da loja atual (por host).' })
  async current() {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    // `live` diz à vitrine se deve renderizar a loja ou a tela "em preparação":
    // uma loja em rascunho (ainda não publicada) não aparece ao cliente.
    const goLive = await this.goLive.status(tenant);
    const paymentReady = goLive.items.find((item) => item.key === 'payment')?.done ?? false;
    return {
      name: tenant.name,
      slug: tenant.slug,
      live: tenant.isLive,
      verified: tenant.isLive &&
        tenant.customDomainStatus === 'verified' &&
        paymentReady,
    };
  }

  @Get('public-stats')
  @Public()
  @ApiOperation({ summary: 'Contadores públicos reais da plataforma.' })
  publicStats() {
    return this.tenants.publicStats();
  }

  /** Dados da loja atual (painel admin): plano, limites, onboarding. */
  @Get('me')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dados e plano da loja atual.' })
  async me() {
    const tenant = await this.requireCurrentTenant();
    return {
      ...this.toSafeTenant(tenant),
      planLabel: PLAN_LABELS[tenant.effectivePlan],
      limits: this.tenants.limitsFor(tenant.effectivePlan),
      // Consumo atual — o painel mostra "18 de 25 produtos" e sugere upgrade
      // ANTES de o lojista esbarrar no limite. `ordersThisMonth` é a base de
      // um futuro fair-use por pedidos/mês (por ora, só medição/visibilidade).
      usage: {
        products: await this.products.countAll(),
        ordersThisMonth: await this.tenants.ordersThisMonthForTenant(
          tenant.id as string,
        ),
      },
      // O wizard só mostra o botão "gerar com IA" quando a plataforma tem a
      // credencial configurada.
      aiCopyEnabled: this.ai.enabled,
      referral: await this.tenants.referralInfo(tenant.id as string),
    };
  }

  /** Gera textos do banner por IA a partir do perfil (usado no onboarding). */
  @Post('me/onboarding/copy')
  @Roles('master')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gera título/subtítulo/tagline da vitrine por IA.' })
  async generateOnboardingCopy(@Body() dto: StoreProfileDto) {
    const tenant = await this.requireCurrentTenant();
    return this.ai.generateStoreCopy({
      storeName: tenant.name,
      personality: dto.personality ?? null,
      occasions: dto.occasions ?? [],
      goal: dto.goal ?? null,
      region: dto.region ?? '',
    });
  }

  /** Atualização da própria loja pelo admin (nome, domínio, onboarding). */
  @Patch('me')
  @Roles('master')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza dados da loja atual.' })
  async updateMe(@Body() dto: UpdateMyTenantDto) {
    const tenant = await this.requireCurrentTenant();

    const updated = await this.tenants.update(tenant.id as string, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.onboardingCompleted !== undefined
        ? { onboardingCompleted: dto.onboardingCompleted }
        : {}),
      ...(dto.profile !== undefined
        ? {
            profile: {
              personality: dto.profile.personality ?? null,
              occasions: dto.profile.occasions ?? [],
              goal: dto.profile.goal ?? null,
              region: dto.profile.region ?? '',
            },
          }
        : {}),
    });
    return this.toSafeTenant(updated);
  }

  // ——— Go-live (gate de publicação da vitrine) ———

  /** Pré-voo de publicação: checklist recomputado + se já está no ar. */
  @Get('me/go-live')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Checklist de pré-voo e estado de publicação da loja.' })
  async goLiveStatus() {
    const tenant = await this.requireCurrentTenant();
    return this.goLive.status(tenant);
  }

  /** Publica a loja. Só passa quando o checklist obrigatório está cumprido. */
  @Post('me/go-live')
  @Roles('master')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Publica a loja (vitrine no ar) após o pré-voo.' })
  async publish(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    const tenant = await this.requireCurrentTenant();

    if (tenant.isLive) return this.goLive.status(tenant);

    const status = await this.goLive.status(tenant);
    if (!status.ready) {
      throw new ForbiddenException(
        'A loja ainda não cumpriu os itens obrigatórios para publicar.',
      );
    }

    const updated = await this.tenants.update(tenant.id as string, {
      goLiveAt: new Date(),
    });
    await this.audit.record({
      action: 'tenant.published',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: `Loja "${tenant.name}" publicada (vitrine no ar).`,
    });
    return this.goLive.status(updated);
  }

  /** Despublica: volta a loja para rascunho (vitrine em preparação). */
  @Delete('me/go-live')
  @Roles('master')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Despublica a loja (volta a rascunho).' })
  async unpublish(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    const tenant = await this.requireCurrentTenant();

    if (!tenant.goLiveAt) return this.goLive.status(tenant);

    const updated = await this.tenants.update(tenant.id as string, {
      goLiveAt: null,
    });
    await this.audit.record({
      action: 'tenant.unpublished',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: `Loja "${tenant.name}" despublicada (voltou a rascunho).`,
    });
    return this.goLive.status(updated);
  }

  // ——— Domínio próprio (posse comprovada por DNS antes de rotear) ———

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
  @ApiOperation({ summary: 'Solicita um domínio próprio e retorna o DNS a configurar.' })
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

  private assertCustomDomainAllowed(tenant: TenantDocument): void {
    if (!this.tenants.limitsFor(tenant.effectivePlan).allowCustomDomain) {
      throw new ForbiddenException(
        'Domínio próprio é exclusivo do plano Profissional.',
      );
    }
  }

  // ——— Rotas de plataforma (superadmin) ———

  /**
   * Domínios próprios verificados. Consumido por `scripts/sync-custom-domains.sh`
   * para emitir certificado e publicar o server block do nginx de cada um.
   */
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
      domains: items.map((t) => ({
        domain: t.customDomain,
        slug: t.slug,
        verifiedAt: t.customDomainVerifiedAt,
      })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  @Get()
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista lojas paginadas com contagens (plataforma).' })
  async listAll(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [{ items, total }, summary] = await Promise.all([
      this.tenants.listAllPaginated(page, limit),
      this.tenants.platformSummary(),
    ]);
    const counts = await this.tenants.countsByTenant(
      items.map((tenant) => tenant.id as string),
    );
    return {
      tenants: items.map((tenant) => ({
        ...tenant,
        stats: counts.get(tenant.id as string) ?? {
          products: 0,
          orders: 0,
          admins: 0,
          ordersThisMonth: 0,
        },
      })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      summary,
    };
  }

  @Patch(':id')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza uma loja (status, plano, domínio).' })
  async updateTenant(@Param('id') id: string, @Body() dto: UpdateTenantDto) {
    const updated = await this.tenants.update(id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.plan !== undefined ? { plan: dto.plan } : {}),
      /*
       * O superadmin configura domínio manualmente como ação de suporte, então
       * o valor já entra VERIFICADO — a plataforma está atestando a posse no
       * lugar do DNS. Deixar 'pending' aqui faria o domínio simplesmente não
       * rotear, sem nenhum sinal de por quê.
       */
      ...(dto.customDomain !== undefined
        ? dto.customDomain === ''
          ? {
              customDomain: null,
              customDomainStatus: 'pending' as const,
              customDomainToken: null,
              customDomainVerifiedAt: null,
            }
          : {
              customDomain: dto.customDomain,
              customDomainStatus: 'verified' as const,
              customDomainVerifiedAt: new Date(),
            }
        : {}),
    });
    // Rebaixar para Grátis reconcilia o estado da loja (produtos, gateway,
    // domínio) — mesmo furo que o downgrade por cobrança fecharia.
    if (dto.plan === 'free' && updated.effectivePlan === 'free') {
      await this.reconciliation.reconcileToFree(updated);
    }
    return updated.toJSON();
  }

  /**
   * Exclusão DEFINITIVA de uma loja e de todos os seus dados (cascata LGPD).
   * Exige a loja suspensa e `?confirm=<slug>` — não existe undo.
   */
  @Delete(':id')
  @Roles('superadmin')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Exclui definitivamente uma loja e todos os seus dados.',
  })
  async purgeTenant(
    @Param('id') id: string,
    @Query('confirm') confirm: string,
  ) {
    return this.purge.purge(id, confirm ?? '');
  }

  @Get(':id/users')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admins de uma loja (plataforma).' })
  async listTenantUsers(@Param('id') id: string) {
    const tenant = await this.tenants.findById(id);
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    const users = await this.users.findAllByTenant(id);
    return { users: users.map((u) => u.toJSON()) };
  }

  @Patch(':id/users/:userId/password')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Redefine a senha de um admin de loja (suporte).' })
  async resetTenantUserPassword(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const ok = await this.users.resetPassword(id, userId, passwordHash);
    if (!ok) throw new NotFoundException('Usuário não encontrado nesta loja.');
    return { ok: true };
  }

  private async requireCurrentTenant(): Promise<TenantDocument> {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return tenant;
  }

  /** Shape público do tenant — sem IDs de billing internos. */
  private toSafeTenant(tenant: TenantDocument) {
    return {
      id: tenant.id as string,
      name: tenant.name,
      slug: tenant.slug,
      customDomain: tenant.customDomain,
      customDomainStatus: tenant.customDomainStatus,
      status: tenant.status,
      // `plan` = o que foi contratado; `effectivePlan` = o que vale agora
      // (inclui teste gratuito e período de graça da inadimplência).
      plan: tenant.plan,
      effectivePlan: tenant.effectivePlan,
      inTrial: tenant.inTrial,
      trialEndsAt: tenant.trialEndsAt,
      pastDueSince: tenant.pastDueSince,
      onboardingCompleted: tenant.onboardingCompleted,
      goLiveAt: tenant.goLiveAt ? tenant.goLiveAt.toISOString() : null,
      live: tenant.isLive,
      profile: {
        personality: tenant.profile?.personality ?? null,
        occasions: tenant.profile?.occasions ?? [],
        goal: tenant.profile?.goal ?? null,
        region: tenant.profile?.region ?? '',
      },
    };
  }
}
