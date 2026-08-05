import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { LoyaltyProgramService } from '../loyalty/loyalty-program.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { MailService } from '../mail/mail.service';
import type { MailTone } from '../mail/mail-loyalty.templates';
import { OrdersRepository } from '../orders/orders.repository';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';

/** Dias após a entrega para convidar o cliente a avaliar. */
const INVITE_AFTER_DAYS = 7;

const LOCK = 'reviews:invite';
const LOCK_TTL_MS = 20 * 60_000;

/**
 * Convite para avaliar, uma semana depois da entrega.
 *
 * A janela não é arbitrária: antes disso as flores ainda estão bonitas e a
 * avaliação mede a expectativa, não a experiência; muito depois, o cliente já
 * esqueceu. Sete dias é quando ele sabe se o arranjo durou — que é exatamente
 * a informação que falta para quem está decidindo a compra.
 *
 * `reviewInviteSentAt` garante UM convite por pedido, para sempre.
 */
@Injectable()
export class ReviewInviteService {
  private readonly logger = new Logger(ReviewInviteService.name);
  private readonly platformDomain: string;

  constructor(
    private readonly orders: OrdersRepository,
    private readonly tenants: TenantsService,
    private readonly settings: SettingsService,
    private readonly programs: LoyaltyProgramService,
    private readonly mail: MailService,
    private readonly locks: CronLockService,
    config: ConfigService,
  ) {
    this.platformDomain =
      config.get<string>('platformDomain') ?? 'floraelis.com.br';
  }

  @Cron(CronExpression.EVERY_DAY_AT_10AM)
  async invite(): Promise<void> {
    await this.locks.run(LOCK, LOCK_TTL_MS, () => this.inviteAllTenants());
  }

  private async inviteAllTenants(): Promise<void> {
    const cutoff = new Date(
      Date.now() - INVITE_AFTER_DAYS * 24 * 60 * 60 * 1000,
    );
    for (const tenant of await this.tenants.listActive()) {
      try {
        await runWithTenant(tenantStoreOf(tenant), () =>
          this.inviteTenant(tenant, cutoff),
        );
      } catch (err) {
        this.logger.error(
          `Convite de avaliação falhou para a loja "${tenant.slug}"`,
          err as Error,
        );
      }
    }
  }

  private async inviteTenant(
    tenant: TenantDocument,
    cutoff: Date,
  ): Promise<void> {
    const orders = await this.orders.findAwaitingReviewInvite(cutoff);
    if (orders.length === 0) return;

    const [settings, program] = await Promise.all([
      this.settings.getSettings(),
      this.programs.getActive(),
    ]);
    const tone = (settings.theme?.brandTone || undefined) as MailTone | undefined;
    // Só promete pontos se o programa estiver ligado — prometer recompensa que
    // não existe é pior do que não prometer nada.
    const maxPoints = program
      ? LoyaltyService.reviewPointsFor(program, {
          textLength: program.reviewPoints.longTextMinLength,
          hasPhoto: true,
        })
      : 0;
    const base = this.storeUrlOf(tenant);

    let sent = 0;
    for (const order of orders) {
      const email = order.customerEmail;
      if (!email) continue;
      const reviewUrl = `${base}/avaliar/${order.id as string}?token=${order.accessToken}`;
      await this.mail.sendReviewInvite(email, {
        name: order.customerName || 'cliente',
        storeName: tenant.name,
        reviewUrl,
        points: maxPoints,
        tone,
      });
      await this.orders.markReviewInviteSent(order.id as string);
      sent += 1;
    }
    if (sent) {
      this.logger.log(`Loja "${tenant.slug}": ${sent} convite(s) de avaliação.`);
    }
  }

  private storeUrlOf(tenant: TenantDocument): string {
    return tenant.customDomain
      ? `https://${tenant.customDomain}`
      : `https://${tenant.slug}.${this.platformDomain}`;
  }
}
