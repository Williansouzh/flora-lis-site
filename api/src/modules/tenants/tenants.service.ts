import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { CacheInvalidationBus } from 'src/common/redis/cache-invalidation.bus';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { Tenant, TenantDocument, type TenantPlan } from './schemas/tenant.schema';
import { PLAN_LIMITS, type PlanLimits } from './plans';

const CACHE_TTL_MS = 60_000;
/** Canal pub/sub que sinaliza às demais réplicas para limpar o cache local. */
const CACHE_CHANNEL = 'tenant:cache:invalidate';

interface CacheEntry {
  tenant: TenantDocument | null;
  expiresAt: number;
}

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
export class TenantsService implements OnModuleInit {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly platformDomain: string;
  private readonly defaultSlug: string;
  private readonly planPrices: Record<TenantPlan, number>;

  constructor(
    @InjectModel(Tenant.name) private readonly model: Model<TenantDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly cacheBus: CacheInvalidationBus,
    config: ConfigService,
  ) {
    this.platformDomain = (config.get<string>('platformDomain') ?? '').toLowerCase();
    this.defaultSlug = config.get<string>('defaultTenantSlug') ?? 'flora-lis';
    this.planPrices = {
      free: 0,
      essential: config.get<number>('essentialPlanPrice') ?? 7900,
      pro: config.get<number>('proPlanPrice') ?? 14900,
      complete: config.get<number>('completePlanPrice') ?? 24900,
    };
  }

  async onModuleInit(): Promise<void> {
    // Invalidação vinda de OUTRA réplica: limpa só o cache local (não republica,
    // senão dois nós ecoariam a mensagem indefinidamente).
    await this.cacheBus.subscribe(CACHE_CHANNEL, () => this.cache.clear());
  }

  /** Limpa o cache local e propaga a invalidação às demais réplicas. */
  private invalidateCache(): void {
    this.cache.clear();
    this.cacheBus.publish(CACHE_CHANNEL);
  }

  /**
   * Resolve o tenant dono de um host HTTP:
   *  - domínio raiz da plataforma / localhost / IP → tenant padrão;
   *  - `{slug}.{PLATFORM_DOMAIN}` → busca por slug;
   *  - qualquer outro host → busca por customDomain.
   */
  async resolveByHost(rawHost: string): Promise<TenantDocument | null> {
    const host = normalizeHost(rawHost);
    if (!host) return this.findBySlugCached(this.defaultSlug);

    if (host === this.platformDomain || host === 'localhost' || isIpAddress(host)) {
      return this.findBySlugCached(this.defaultSlug);
    }

    if (this.platformDomain && host.endsWith(`.${this.platformDomain}`)) {
      const sub = host.slice(0, -(this.platformDomain.length + 1));
      if (!sub || sub === 'www') return this.findBySlugCached(this.defaultSlug);
      // Subdomínios aninhados (a.b.dominio) não são lojas válidas.
      if (sub.includes('.')) return null;
      return this.findBySlugCached(sub);
    }

    return this.findByCustomDomainCached(host);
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
    const [documents, total] = await Promise.all([
      this.model
        .find()
        .select(
          [
            'name',
            'slug',
            'customDomain',
            'status',
            'plan',
            'planActivatedAt',
            'onboardingCompleted',
            'createdAt',
          ].join(' '),
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(),
    ]);
    return { items: documents.map(toApiEntity), total };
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
      this.invalidateCache();
      return tenant;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('Este endereço de loja já está em uso.');
      }
      throw err;
    }
  }

  async referralInfo(tenantId: string) {
    const tenant = await this.model.findById(tenantId).select('referralCode').lean().exec();
    return {
      code: tenant?.referralCode ?? '',
      referrals: await this.model.countDocuments({ referredByTenantId: new Types.ObjectId(tenantId) }),
    };
  }

  async publicStats(): Promise<{ liveStores: number }> {
    return {
      liveStores: await this.model.countDocuments({
        status: 'active',
        goLiveAt: { $ne: null, $lte: new Date() },
      }),
    };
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
    this.invalidateCache();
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
    this.invalidateCache();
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
    type Stats = {
      products: number;
      orders: number;
      admins: number;
      ordersThisMonth: number;
    };
    const counts = new Map<string, Stats>();
    if (tenantIds.length === 0) return counts;
    const ids = tenantIds.map((id) => new Types.ObjectId(id));
    const monthStart = this.startOfCurrentMonth();
    const ensure = (id: string) => {
      let entry = counts.get(id);
      if (!entry) {
        entry = { products: 0, orders: 0, admins: 0, ordersThisMonth: 0 };
        counts.set(id, entry);
      }
      return entry;
    };

    // `ordersThisMonth` sai da MESMA coleção de orders, só com o recorte do
    // mês corrente — é a métrica que sustenta um fair-use/quota de pedidos por
    // mês (medição antes de precificar).
    const aggregations: {
      name: string;
      key: keyof Stats;
      extra: Record<string, unknown>;
    }[] = [
      { name: 'products', key: 'products', extra: {} },
      { name: 'orders', key: 'orders', extra: {} },
      { name: 'adminusers', key: 'admins', extra: {} },
      {
        name: 'orders',
        key: 'ordersThisMonth',
        extra: { createdAt: { $gte: monthStart } },
      },
    ];
    await Promise.all(
      aggregations.map(async ({ name, key, extra }) => {
        const rows = await this.connection
          .collection(name)
          .aggregate<{ _id: Types.ObjectId | null; total: number }>([
            { $match: { tenantId: { $in: ids }, ...extra } },
            { $group: { _id: '$tenantId', total: { $sum: 1 } } },
          ])
          .toArray();
        for (const row of rows) {
          if (row._id) ensure(row._id.toString())[key] = row.total;
        }
      }),
    );
    return counts;
  }

  /** Pedidos da loja no mês corrente — alimenta o `usage` do painel da loja. */
  async ordersThisMonthForTenant(tenantId: string): Promise<number> {
    return this.connection.collection('orders').countDocuments({
      tenantId: new Types.ObjectId(tenantId),
      createdAt: { $gte: this.startOfCurrentMonth() },
    });
  }

  /** Início do mês corrente em UTC — recorte comum das métricas de volume. */
  private startOfCurrentMonth(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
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
    const now = new Date();
    const cutoff30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const monthStart = this.startOfCurrentMonth();
    const [tenants, proTenants, orders, ordersThisMonth, trials, pastDue, newLast30d] =
      await Promise.all([
        this.model.countDocuments(),
        this.model.countDocuments({ plan: { $ne: 'free' } }),
        this.connection.collection('orders').countDocuments(),
        this.connection
          .collection('orders')
          .countDocuments({ createdAt: { $gte: monthStart } }),
        this.model.countDocuments({
          plan: 'free',
          trialEndsAt: { $gt: now },
        }),
        this.model.countDocuments({
          pastDueSince: { $ne: null },
          plan: { $ne: 'free' },
        }),
        this.model.countDocuments({ createdAt: { $gte: cutoff30 } }),
      ]);
    return {
      tenants,
      proTenants,
      orders,
      ordersThisMonth,
      trials,
      pastDue,
      newLast30d,
      mrrCents: await this.estimatedMrr(),
    };
  }

  private async estimatedMrr(): Promise<number> {
    const rows = await this.model.aggregate<{ _id: TenantPlan; count: number }>([
      { $match: { plan: { $ne: 'free' } } },
      { $group: { _id: '$plan', count: { $sum: 1 } } },
    ]);
    return rows.reduce(
      (total, row) => total + (this.planPrices[row._id] ?? 0) * row.count,
      0,
    );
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

  private async findBySlugCached(slug: string): Promise<TenantDocument | null> {
    return this.cached(`slug:${slug}`, () => this.findBySlug(slug));
  }

  /**
   * Só domínio VERIFICADO resolve tráfego. Sem o filtro de status, bastaria um
   * lojista digitar o domínio de terceiros no painel para a plataforma passar a
   * respondê-lo — a verificação por DNS existe justamente para isso.
   */
  private async findByCustomDomainCached(host: string): Promise<TenantDocument | null> {
    return this.cached(`domain:${host}`, () =>
      this.model
        .findOne({ customDomain: host, customDomainStatus: 'verified' })
        .exec(),
    );
  }

  private async cached(
    key: string,
    loader: () => Promise<TenantDocument | null>,
  ): Promise<TenantDocument | null> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.tenant;
    const tenant = await loader();
    // Hosts arbitrários também geram entradas (resultado null) — o teto evita
    // crescimento sem limite sob scan de subdomínios.
    if (this.cache.size >= 1000) this.cache.clear();
    this.cache.set(key, { tenant, expiresAt: Date.now() + CACHE_TTL_MS });
    return tenant;
  }
}

function normalizeHost(raw: string): string {
  return raw.toLowerCase().trim().replace(/:\d+$/, '').replace(/^www\./, '');
}

function isIpAddress(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
}
