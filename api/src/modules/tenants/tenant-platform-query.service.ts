import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { Tenant, TenantDocument, type TenantPlan } from './schemas/tenant.schema';

export interface TenantUsageCounts {
  products: number;
  orders: number;
  admins: number;
  ordersThisMonth: number;
}

/** Consultas de leitura da plataforma, sem decisões de lifecycle do tenant. */
@Injectable()
export class TenantPlatformQueryService {
  private readonly planPrices: Record<TenantPlan, number>;

  constructor(
    @InjectModel(Tenant.name) private readonly model: Model<TenantDocument>,
    @InjectConnection() private readonly connection: Connection,
    config: ConfigService,
  ) {
    this.planPrices = {
      free: 0,
      essential: config.get<number>('essentialPlanPrice') ?? 7900,
      pro: config.get<number>('proPlanPrice') ?? 14900,
      complete: config.get<number>('completePlanPrice') ?? 24900,
    };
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
            'name', 'slug', 'customDomain', 'status', 'plan', 'planActivatedAt',
            'onboardingCompleted', 'createdAt',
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

  async referralInfo(tenantId: string) {
    const tenant = await this.model
      .findById(tenantId)
      .select('referralCode')
      .lean()
      .exec();
    return {
      code: tenant?.referralCode ?? '',
      referrals: await this.model.countDocuments({
        referredByTenantId: new Types.ObjectId(tenantId),
      }),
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

  async countsByTenant(tenantIds: string[]): Promise<Map<string, TenantUsageCounts>> {
    const counts = new Map<string, TenantUsageCounts>();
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
    const aggregations: {
      name: string;
      key: keyof TenantUsageCounts;
      extra: Record<string, unknown>;
    }[] = [
      { name: 'products', key: 'products', extra: {} },
      { name: 'orders', key: 'orders', extra: {} },
      { name: 'adminusers', key: 'admins', extra: {} },
      { name: 'orders', key: 'ordersThisMonth', extra: { createdAt: { $gte: monthStart } } },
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

  ordersThisMonthForTenant(tenantId: string): Promise<number> {
    return this.connection.collection('orders').countDocuments({
      tenantId: new Types.ObjectId(tenantId),
      createdAt: { $gte: this.startOfCurrentMonth() },
    });
  }

  async platformSummary(): Promise<{
    tenants: number;
    proTenants: number;
    orders: number;
    ordersThisMonth: number;
    trials: number;
    pastDue: number;
    newLast30d: number;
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
        this.connection.collection('orders').countDocuments({ createdAt: { $gte: monthStart } }),
        this.model.countDocuments({ plan: 'free', trialEndsAt: { $gt: now } }),
        this.model.countDocuments({ pastDueSince: { $ne: null }, plan: { $ne: 'free' } }),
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

  private startOfCurrentMonth(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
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
}
