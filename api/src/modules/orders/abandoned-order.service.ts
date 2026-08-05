import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { CouponAutomationService } from '../coupons/coupon-automation.service';
import { LoyaltyProgramService } from '../loyalty/loyalty-program.service';
import { MailService } from '../mail/mail.service';
import { TenantsService } from '../tenants/tenants.service';
import { TenantDocument } from '../tenants/schemas/tenant.schema';
import { OrdersRepository } from './orders.repository';

/** Horas após a criação para lembrar um pedido ainda não pago. */
const ABANDONED_AFTER_HOURS = 3;

/** Nome e TTL do lease que impede duas réplicas de mandar o mesmo lembrete. */
const LOCK = 'orders:abandoned-recovery';
const LOCK_TTL_MS = 15 * 60_000;

/**
 * Recuperação de "carrinho abandonado": um pedido nasce `paymentStatus:pending`
 * (Pix/gateway aguardando). Se o cliente informou e-mail e não pagou em algumas
 * horas, mandamos UM lembrete com o link para concluir o pagamento. Reusa o
 * pedido pendente — sem armazenar carrinho especulativo (limpo p/ LGPD).
 */
@Injectable()
export class AbandonedOrderService {
  private readonly logger = new Logger(AbandonedOrderService.name);
  private readonly platformDomain: string;

  constructor(
    private readonly orders: OrdersRepository,
    private readonly tenants: TenantsService,
    private readonly mail: MailService,
    private readonly couponAutomation: CouponAutomationService,
    private readonly programs: LoyaltyProgramService,
    private readonly locks: CronLockService,
    config: ConfigService,
  ) {
    this.platformDomain =
      config.get<string>('platformDomain') ?? 'floraelis.com.br';
  }

  // O lock garante um único envio por tick mesmo com a API em várias réplicas.
  @Cron(CronExpression.EVERY_HOUR)
  async recover(): Promise<void> {
    await this.locks.run(LOCK, LOCK_TTL_MS, () => this.recoverAllTenants());
  }

  private async recoverAllTenants(): Promise<void> {
    const cutoff = new Date(Date.now() - ABANDONED_AFTER_HOURS * 60 * 60 * 1000);
    const tenants = await this.tenants.listActive();
    for (const tenant of tenants) {
      try {
        await runWithTenant(tenantStoreOf(tenant), () =>
          this.recoverTenant(tenant, cutoff),
        );
      } catch (err) {
        this.logger.error(
          `Recuperação de pedidos falhou para a loja "${tenant.slug}"`,
          err as Error,
        );
      }
    }
  }

  private async recoverTenant(
    tenant: TenantDocument,
    cutoff: Date,
  ): Promise<void> {
    const orders = await this.orders.findAbandonedUnpaid(cutoff);
    if (orders.length === 0) return;

    const base = tenant.customDomain
      ? `https://${tenant.customDomain}`
      : `https://${tenant.slug}.${this.platformDomain}`;

    /*
     * O cupom é OPCIONAL e nasce desligado (`abandonedCartPercent: 0`). Numa
     * floricultura, boa parte dos "abandonos" é só um Pix que o cliente paga
     * meia hora depois — dar desconto a todos eles é queimar margem em quem já
     * ia comprar. Quando a loja escolhe incentivar, o cupom é pessoal e de uso
     * único, e o mesmo cliente recebe sempre o mesmo código.
     */
    const automation = (await this.programs.getActive())?.automation;

    let sent = 0;
    for (const order of orders) {
      const email = order.customerEmail;
      if (!email) continue;
      const coupon =
        automation && automation.abandonedCartPercent > 0
          ? await this.couponAutomation.ensurePersonalCoupon({
              email,
              ruleType: 'abandoned_cart',
              percent: automation.abandonedCartPercent,
              validForDays: automation.abandonedCartValidDays,
            })
          : null;
      const orderUrl = `${base}/checkout/sucesso/${order.id as string}?token=${order.accessToken}`;
      await this.mail.sendCartRecovery(email, {
        name: order.customerName || 'cliente',
        storeName: tenant.name,
        orderUrl,
        couponCode: coupon?.code,
        couponLabel: coupon ? CouponAutomationService.describe(coupon) : undefined,
      });
      await this.orders.markRecoverySent(order.id as string);
      sent += 1;
    }
    this.logger.log(
      `Loja "${tenant.slug}": ${sent} lembrete(s) de pagamento enviado(s).`,
    );
  }
}
