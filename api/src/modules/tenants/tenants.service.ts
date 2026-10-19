import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { Tenant, TenantDocument, type TenantPlan } from './schemas/tenant.schema';
import { PLAN_LIMITS, type PlanLimits } from './plans';
import { TenantPlatformQueryService } from './tenant-platform-query.service';
import { TenantHostResolverService } from './tenant-host-resolver.service';

const RESERVED_SLUGS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'painel',
  'plataforma',
  'docs',
  'status',
  'mail',
  'suporte',
]);

/**
 * Resolução e gestão de tenants. A resolução por host roda em TODA request
 * (middleware), então mantém um cache em memória com TTL curto — leitura local
 * rápida, sem round-trip. Atualizações de tenant limpam o cache local e, quando
 * há Redis, sinalizam às demais réplicas para limparem o delas (via pub/sub); o
 * TTL de 60s é a rede de segurança. Sem Redis (instância única), o cache local
 * já é coerente.
 */
@Injectable()
export class TenantsService {
  constructor(
    @InjectModel(Tenant.name) private readonly model: Model<TenantDocument>,
    private readonly hostResolver: TenantHostResolverService,
    private readonly platformQueries: TenantPlatformQueryService,
  ) {}

  /**
   * Resolve o tenant dono de um host HTTP:
   *  - domínio raiz da plataforma / localhost / IP → tenant padrão;
   *  - `{slug}.{PLATFORM_DOMAIN}` → busca por slug;
   *  - qualquer outro host → busca por customDomain.
   */
  async resolveByHost(rawHost: string): Promise<TenantDocument | null> {
    return this.hostResolver.resolve(rawHost);
  }

  isServedHost(rawHost: string): Promise<boolean> {
    return this.hostResolver.isServedHost(rawHost);
  }

  async findBySlug(slug: string): Promise<TenantDocument | null> {
    return this.model.findOne({ slug: slug.toLowerCase().trim() }).exec();
  }

  async findById(id: string): Promise<TenantDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.model.findById(id).exec();
  }

  /** Dono atual de um domínio, verificado ou pendente (checagem de conflito). */
  async findByCustomDomain(domain: string): Promise<TenantDocument | null> {
    return this.model.findOne({ customDomain: domain }).exec();
  }

  /** Domínios prontos para emissão de certificado (script de TLS). */
  async listVerifiedCustomDomainsPaginated(
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Tenant>[]; total: number }> {
    const filter = {
      customDomainStatus: 'verified' as const,
      customDomain: { $ne: null },
      status: 'active' as const,
    };
    const [documents, total] = await Promise.all([
      this.model
        .find(filter)
        .select('slug customDomain customDomainVerifiedAt')
        .sort({ customDomain: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(filter),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  async findByPreapprovalId(preapprovalId: string): Promise<TenantDocument | null> {
    return this.model.findOne({ mpPreapprovalId: preapprovalId }).exec();
  }

  async listAllPaginated(
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Tenant>[]; total: number }> {
    return this.platformQueries.listAllPaginated(page, limit);
  }

  /** Lojas ativas — usado pelos crons para iterar tenant a tenant. */
  listActive(): Promise<TenantDocument[]> {
    return this.model.find({ status: 'active' }).exec();
  }

  async create(data: { name: string; slug: string; referralCode?: string }): Promise<TenantDocument> {
    const slug = data.slug.toLowerCase().trim();
    this.assertSlugAllowed(slug);
    try {
      // O índice único é a verificação de disponibilidade: um findOne prévio
      // deixaria uma janela de corrida entre dois signups simultâneos.
      const referrer = data.referralCode
        ? await this.model.findOne({ referralCode: data.referralCode.toUpperCase() }).select('_id').exec()
        : null;
      const tenant = await this.model.create({
        name: data.name.trim(),
        slug,
        referralCode: `FLORA-${randomBytes(4).toString('hex').toUpperCase()}`,
        referredByTenantId: referrer?._id ?? null,
      });
      this.hostResolver.invalidate();
      return tenant;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('Este endereço de loja já está em uso.');
      }
      throw err;
    }
  }

  async referralInfo(tenantId: string) {
    return this.platformQueries.referralInfo(tenantId);
  }

  async publicStats(): Promise<{ liveStores: number }> {
    return this.platformQueries.publicStats();
  }

  async update(
    id: string,
    patch: Partial<
      Pick<
        Tenant,
        | 'name'
        | 'customDomain'
        | 'status'
        | 'plan'
        | 'planActivatedAt'
        | 'mpPreapprovalId'
        | 'pendingPlan'
        | 'onboardingCompleted'
        | 'onboardingNudgedAt'
        | 'goLiveAt'
        | 'profile'
        | 'trialEndsAt'
        | 'pastDueSince'
        | 'dunningNoticesSent'
        | 'customDomainStatus'
        | 'customDomainToken'
        | 'customDomainVerifiedAt'
      >
    >,
  ): Promise<TenantDocument> {
    if (patch.customDomain) {
      patch = { ...patch, customDomain: normalizeHost(patch.customDomain) };
    }
    const updated = await this.model
      .findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true })
      .exec();
    if (!updated) throw new NotFoundException('Loja não encontrada.');
    this.hostResolver.invalidate();
    return updated;
  }

  async setPlan(id: string, plan: TenantPlan, mpPreapprovalId: string | null): Promise<void> {
    await this.update(id, {
      plan,
      mpPreapprovalId,
      planActivatedAt: plan !== 'free' ? new Date() : null,
      pendingPlan: null,
      // Trocar de plano encerra qualquer inadimplência anterior: virar pro é
      // regularização; virar free é o desfecho dela.
      pastDueSince: null,
      dunningNoticesSent: 0,
    });
  }

  /** Inicia o período de graça: a cobrança falhou, a loja ainda não caiu. */
  async markPastDue(id: string): Promise<void> {
    await this.update(id, { pastDueSince: new Date(), dunningNoticesSent: 0 });
  }

  /** Pagamento voltou a passar dentro da graça. */
  async clearPastDue(id: string): Promise<void> {
    await this.update(id, { pastDueSince: null, dunningNoticesSent: 0 });
  }

  /** Registra que mais um aviso de cobrança foi enviado. */
  async recordDunningNotice(id: string, count: number): Promise<void> {
    await this.update(id, { dunningNoticesSent: count });
  }

  /** Concede o teste gratuito do plano Profissional (usado no cadastro). */
  async startTrial(id: string, days: number): Promise<void> {
    const endsAt = new Date();
    endsAt.setDate(endsAt.getDate() + days);
    await this.update(id, { trialEndsAt: endsAt });
  }

  /** Lojas inadimplentes — o cron de dunning itera sobre elas. */
  listPastDue(): Promise<TenantDocument[]> {
    return this.model.find({ pastDueSince: { $ne: null }, plan: { $ne: 'free' } }).exec();
  }

  /** Lojas com teste gratuito ainda não vencido (para avisar do fim). */
  listOnTrial(): Promise<TenantDocument[]> {
    return this.model
      .find({ plan: 'free', trialEndsAt: { $gt: new Date() } })
      .exec();
  }

  /**
   * Lojas que criaram a conta há mais de `days` dias, não concluíram o
   * onboarding e ainda não receberam o lembrete. Alvo do nudge de configuração.
   */
  listNeedingOnboardingNudge(days: number): Promise<TenantDocument[]> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.model
      .find({
        status: 'active',
        onboardingCompleted: false,
        onboardingNudgedAt: null,
        createdAt: { $lte: cutoff },
      })
      .exec();
  }

  async markOnboardingNudged(id: string): Promise<void> {
    await this.update(id, { onboardingNudgedAt: new Date() });
  }

  limitsFor(plan: string): PlanLimits {
    return PLAN_LIMITS[plan as TenantPlan] ?? PLAN_LIMITS.free;
  }

  /** Remoção usada apenas na compensação do signup (admin falhou ao criar). */
  async remove(id: string): Promise<void> {
    await this.model.findByIdAndDelete(id).exec();
    this.hostResolver.invalidate();
  }

  /**
   * Contagens somente das lojas presentes na página. O filtro antes do group
   * impede que abrir a plataforma varra estatísticas de todos os tenants.
   */
  async countsByTenant(tenantIds: string[]): Promise<
    Map<
      string,
      { products: number; orders: number; admins: number; ordersThisMonth: number }
    >
  > {
    return this.platformQueries.countsByTenant(tenantIds);
  }

  /** Pedidos da loja no mês corrente — alimenta o `usage` do painel da loja. */
  async ordersThisMonthForTenant(tenantId: string): Promise<number> {
    return this.platformQueries.ordersThisMonthForTenant(tenantId);
  }

  /** Totais globais baratos para os cards, sem materializar documentos. */
  async platformSummary(): Promise<{
    tenants: number;
    proTenants: number;
    orders: number;
    /** Pedidos em toda a plataforma no mês corrente (volume real). */
    ordersThisMonth: number;
    /** Lojas em teste gratuito (funil de conversão). */
    trials: number;
    /** Lojas com cobrança falhando (risco de churn). */
    pastDue: number;
    /** Lojas criadas nos últimos 30 dias. */
    newLast30d: number;
    /** Receita recorrente mensal estimada, em centavos (pro × preço). */
    mrrCents: number;
  }> {
    return this.platformQueries.platformSummary();
  }

  private assertSlugAllowed(slug: string): void {
    if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(slug)) {
      throw new ConflictException(
        'Endereço inválido: use 3–40 letras minúsculas, números e hífens.',
      );
    }
    if (RESERVED_SLUGS.has(slug)) {
      throw new ConflictException('Este endereço de loja é reservado.');
    }
  }

}

function normalizeHost(raw: string): string {
  return raw.toLowerCase().trim().replace(/:\d+$/, '').replace(/^www\./, '');
}
