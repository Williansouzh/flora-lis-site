import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { runWithTenant } from 'src/common/tenant-context';
import { MailService } from '../mail/mail.service';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import { StockLotRepository } from './stock-lot.repository';

@Injectable()
export class StockAlertsService {
  private readonly logger = new Logger(StockAlertsService.name);

  constructor(
    private readonly lotRepo: StockLotRepository,
    private readonly settings: SettingsService,
    private readonly tenants: TenantsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Verifica lotes que vencem nos próximos 3 dias e envia alerta por email.
   * Crons rodam fora de request HTTP — o contexto de tenant é aberto
   * explicitamente, loja a loja.
   */
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async checkExpiringLots(): Promise<void> {
    const tenants = await this.tenants.listActive();
    for (const tenant of tenants) {
      try {
        await runWithTenant(
          {
            tenantId: tenant.id as string,
            slug: tenant.slug,
            name: tenant.name,
            plan: tenant.plan,
          },
          () => this.checkTenantLots(tenant.slug),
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
