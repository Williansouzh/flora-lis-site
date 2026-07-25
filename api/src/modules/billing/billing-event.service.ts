import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { TenantDocument } from '../tenants/schemas/tenant.schema';
import {
  BillingEvent,
  BillingEventDocument,
  BillingEventType,
} from './schemas/billing-event.schema';

/**
 * Registra e lê o histórico de cobrança da loja. O `record` abre o contexto do
 * tenant (é chamado do webhook da plataforma, sem contexto de request); o `list`
 * roda no contexto do admin logado. Nunca propaga erro no `record` — o histórico
 * é secundário e não pode derrubar o processamento do webhook/cron.
 */
@Injectable()
export class BillingEventService {
  private readonly logger = new Logger(BillingEventService.name);

  constructor(
    @InjectModel(BillingEvent.name)
    private readonly model: Model<BillingEventDocument>,
  ) {}

  async record(
    tenant: TenantDocument,
    type: BillingEventType,
    amountCents: number | null = null,
  ): Promise<void> {
    try {
      await runWithTenant(tenantStoreOf(tenant), () =>
        this.model.create({ type, amountCents }),
      );
    } catch (err) {
      this.logger.error(
        `Falha ao registrar evento de cobrança (${type}) da loja ${tenant.slug}: ${String(err)}`,
      );
    }
  }

  /** Histórico da loja atual (mais recentes primeiro). */
  async list(limit = 50): Promise<ApiEntity<BillingEvent>[]> {
    const docs = await this.model
      .find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    return docs.map(toApiEntity);
  }
}
