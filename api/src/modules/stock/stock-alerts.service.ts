import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { MailService } from '../mail/mail.service';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import { StockLotRepository } from './stock-lot.repository';

/** Nome e TTL do lease que impede duas réplicas de mandarem o mesmo alerta. */
const LOCK = 'stock:expiring-alerts';
const LOCK_TTL_MS = 15 * 60_000;

@Injectable()
export class StockAlertsService {
  private readonly logger = new Logger(StockAlertsService.name);

  constructor(
    private readonly lotRepo: StockLotRepository,
    private readonly settings: SettingsService,
    private readonly tenants: TenantsService,
    private readonly mail: MailService,
    private readonly locks: CronLockService,
  ) {}

  /**
   * Verifica lotes que vencem nos próximos 3 dias e envia alerta por email.
   * Crons rodam fora de request HTTP — o contexto de tenant é aberto
   * explicitamente, loja a loja. O lock garante uma execução por tick mesmo
   * com a API escalada em múltiplas réplicas.
   */
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async checkExpiringLots(): Promise<void> {
    await this.locks.run(LOCK, LOCK_TTL_MS, () => this.checkAllTenants());
  }

  private async checkAllTenants(): Promise<void> {
    const tenants = await this.tenants.listActive();
    for (const tenant of tenants) {
      try {
        await runWithTenant(tenantStoreOf(tenant), () =>
          this.checkTenantLots(tenant.slug),
        );
      } catch (err) {
        this.logger.error(`Alerta de estoque falhou para a loja "${tenant.slug}"`, err);
      }
    }
  }

  private async checkTenantLots(slug: string): Promise<void> {
    const in3Days = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const lots = await this.lotRepo.listExpiring(in3Days);

    if (lots.length === 0) return;

    const emails = await this.settings.getAlertEmails();
    if (emails.length === 0) {
      this.logger.warn(
        `Loja "${slug}": lotes próximos do vencimento mas nenhum email de alerta configurado.`,
      );
      return;
    }

    const payload = lots.map((l) => ({
      productName: l.productName,
      quantity: l.quantity,
      expiresAt: l.expiresAt!,
    }));

    for (const email of emails) {
      await this.mail.sendStockAlert(email, payload);
    }
    this.logger.log(
      `Loja "${slug}": alerta de estoque enviado para ${emails.join(', ')} (${lots.length} lotes).`,
    );
  }
}
