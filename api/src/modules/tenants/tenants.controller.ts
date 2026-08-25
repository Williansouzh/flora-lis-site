import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Locale } from 'src/common/i18n/locales';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { currentTenant } from 'src/common/tenant-context';
import { ProductsRepository } from '../products/products.repository';
import { StoreProfileDto, UpdateMyTenantDto } from './dto/update-tenant.dto';
import { AiCopyService } from './ai-copy.service';
import { GoLiveService } from './go-live.service';
import { PLAN_LABELS } from './plans';
import type { TenantDocument } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';

@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly products: ProductsRepository,
    private readonly ai: AiCopyService,
    private readonly goLive: GoLiveService,
  ) {}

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
    const paymentReady =
      goLive.items.find((item) => item.key === 'payment')?.done ?? false;
    return {
      name: tenant.name,
      slug: tenant.slug,
      live: tenant.isLive,
      verified:
        tenant.isLive &&
        tenant.customDomainStatus === 'verified' &&
        paymentReady,
      /*
       * Idiomas da vitrine. A loja monolíngue (quase todas) devolve um só, e é
       * isso que diz ao storefront para NÃO mostrar o seletor de idioma nem
       * anunciar `hreflang` — anunciar um alternativo que serve o mesmo
       * português conta como conteúdo duplicado para o Google.
       *
       * `defaultLocale` entra na lista mesmo se o lojista o tiver retirado por
       * engano: é o idioma em que a vitrine responde sem prefixo, então ele
       * existe como URL de qualquer forma.
       */
      locales: {
        default: tenant.defaultLocale,
        supported: [
          tenant.defaultLocale,
          ...tenant.supportedLocales.filter(
            (locale) => locale !== tenant.defaultLocale,
          ),
        ],
      },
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
  @Roles('master', 'gerente', 'caixa')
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
      ...(dto.supportedLocales !== undefined
        ? {
            supportedLocales: TenantsController.supportedWithDefault(
              dto.supportedLocales,
              tenant,
            ),
          }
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

  /*
   * O idioma padrão entra na lista mesmo que o lojista o desmarque.
   *
   * Ele é o idioma servido na URL SEM prefixo — a vitrine responde nele de
   * qualquer forma. Deixá-lo de fora produziria uma loja cuja home não está
   * entre os idiomas que ela declara oferecer, e o seletor sumiria justamente
   * do idioma em que o visitante chegou.
   */
  private static supportedWithDefault(
    requested: Locale[],
    tenant: TenantDocument,
  ): Locale[] {
    const unique = [...new Set(requested)];
    return unique.includes(tenant.defaultLocale)
      ? unique
      : [tenant.defaultLocale, ...unique];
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
      /*
       * Os idiomas da vitrine. O painel precisa deles para marcar as caixas do
       * seletor; o payload público (`/tenants/current`) já os expunha, mas ali
       * eles vêm normalizados para o visitante, não para edição.
       */
      locales: {
        default: tenant.defaultLocale,
        supported: TenantsController.supportedWithDefault(
          tenant.supportedLocales,
          tenant,
        ),
      },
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
