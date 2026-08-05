import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { CouponAutomationService } from '../coupons/coupon-automation.service';
import {
  CustomerReminder,
  CustomerReminderDocument,
} from '../crm/schemas/customer-reminder.schema';
import { LoyaltyProgramService } from '../loyalty/loyalty-program.service';
import {
  LoyaltyAccount,
  LoyaltyAccountDocument,
} from '../loyalty/schemas/loyalty-account.schema';
import { MailService } from '../mail/mail.service';
import type { MailTone } from '../mail/mail-loyalty.templates';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';

const OCCASION_LOCK = 'outreach:occasion';
const WIN_BACK_LOCK = 'outreach:win-back';
const LOCK_TTL_MS = 20 * 60_000;

/** Rótulo humano das ocasiões do CRM. */
const OCCASION_LABELS: Record<string, string> = {
  aniversario: 'um aniversário',
  casamento: 'um casamento',
  namoro: 'uma data de namoro',
  maes: 'o Dia das Mães',
  outra: 'uma data especial',
};

/**
 * Régua de relacionamento: lembrar a data e trazer de volta quem sumiu.
 *
 * Vive num módulo próprio porque combina três domínios que não devem depender
 * uns dos outros — CRM (as datas), fidelidade (quem participa e há quanto
 * tempo não compra) e cupons (o incentivo). Aqui a dependência é só de entrada.
 *
 * Os dois fluxos respeitam o opt-in: quem não aderiu ao programa não entra em
 * régua de marketing. É a diferença entre relacionamento e spam — e, sob a
 * LGPD, entre base legítima e problema.
 */
@Injectable()
export class OutreachService {
  private readonly logger = new Logger(OutreachService.name);
  private readonly platformDomain: string;

  constructor(
    @InjectModel(CustomerReminder.name)
    private readonly reminders: Model<CustomerReminderDocument>,
    @InjectModel(LoyaltyAccount.name)
    private readonly accounts: Model<LoyaltyAccountDocument>,
    private readonly programs: LoyaltyProgramService,
    private readonly couponAutomation: CouponAutomationService,
    private readonly tenants: TenantsService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly locks: CronLockService,
    config: ConfigService,
  ) {
    this.platformDomain =
      config.get<string>('platformDomain') ?? 'floraelis.com.br';
  }

  /**
   * Lembrete de data cadastrada. É o e-mail mais valioso do conjunto numa
   * floricultura: a compra é sazonal, e quem esquece a data é o cliente, não
   * a loja.
   */
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async remindOccasions(): Promise<void> {
    await this.locks.run(OCCASION_LOCK, LOCK_TTL_MS, () =>
      this.forEachTenant((tenant) => this.remindTenantOccasions(tenant)),
    );
  }

  /** Reativação de quem não compra há muito tempo. */
  @Cron(CronExpression.EVERY_DAY_AT_11AM)
  async winBack(): Promise<void> {
    await this.locks.run(WIN_BACK_LOCK, LOCK_TTL_MS, () =>
      this.forEachTenant((tenant) => this.winBackTenant(tenant)),
    );
  }

  private async forEachTenant(
    task: (tenant: TenantDocument) => Promise<void>,
  ): Promise<void> {
    for (const tenant of await this.tenants.listActive()) {
      try {
        await runWithTenant(tenantStoreOf(tenant), () => task(tenant));
      } catch (err) {
        this.logger.error(
          `Régua de relacionamento falhou para a loja "${tenant.slug}"`,
          err as Error,
        );
      }
    }
  }

  private async remindTenantOccasions(tenant: TenantDocument): Promise<void> {
    const program = await this.programs.getActive();
    if (!program) return;
    const { automation } = program;

    /*
     * Janela de UM dia à frente do horizonte de antecedência. O cron roda
     * diariamente, então cada data cai na janela exatamente uma vez — sem isso
     * o cliente receberia o mesmo lembrete todos os dias da semana anterior.
     */
    const target = new Date(
      Date.now() + automation.occasionReminderDays * 24 * 60 * 60 * 1000,
    );
    const windowStart = new Date(target.getTime() - 24 * 60 * 60 * 1000);
    const due = await this.reminders
      .find({ active: true, nextDate: { $gt: windowStart, $lte: target } })
      .limit(500)
      .exec();
    if (due.length === 0) return;

    const tone = await this.toneOf();
    const storeUrl = this.storeUrlOf(tenant);
    let sent = 0;

    for (const reminder of due) {
      const account = await this.accounts
        .findOne({ email: reminder.customerEmail })
        .exec();
      // Régua de marketing só para quem aderiu — ver o comentário da classe.
      if (!account?.optInAt) continue;

      const coupon =
        automation.occasionPercent > 0
          ? await this.couponAutomation.ensurePersonalCoupon({
              email: reminder.customerEmail,
              ruleType: 'occasion',
              percent: automation.occasionPercent,
              validForDays: automation.occasionValidDays,
            })
          : null;

      await this.mail.sendOccasionReminder(reminder.customerEmail, {
        name: reminder.customerName || 'cliente',
        storeName: tenant.name,
        occasion: OCCASION_LABELS[reminder.occasion] ?? 'uma data especial',
        date: reminder.nextDate.toLocaleDateString('pt-BR'),
        storeUrl,
        couponCode: coupon?.code,
        tone,
      });
      sent += 1;
    }
    if (sent) {
      this.logger.log(`Loja "${tenant.slug}": ${sent} lembrete(s) de ocasião.`);
    }
  }

  private async winBackTenant(tenant: TenantDocument): Promise<void> {
    const program = await this.programs.getActive();
    if (!program) return;
    const { automation } = program;
    if (automation.winBackPercent <= 0) return;

    const cutoff = new Date(
      Date.now() - automation.winBackAfterDays * 24 * 60 * 60 * 1000,
    );
    /*
     * Janela de um dia, de novo: sem o limite inferior, TODO cliente inativo
     * há mais de 60 dias receberia o e-mail todo santo dia. Assim, cada
     * pessoa entra na régua exatamente quando cruza a linha.
     */
    const windowStart = new Date(cutoff.getTime() - 24 * 60 * 60 * 1000);
    const dormant = await this.accounts
      .find({
        optInAt: { $ne: null },
        ordersCount: { $gt: 0 },
        lastActivityAt: { $gt: windowStart, $lte: cutoff },
      })
      .limit(300)
      .exec();
    if (dormant.length === 0) return;

    const tone = await this.toneOf();
    const storeUrl = this.storeUrlOf(tenant);
    let sent = 0;

    for (const account of dormant) {
      const coupon = await this.couponAutomation.ensurePersonalCoupon({
        email: account.email,
        ruleType: 'win_back',
        percent: automation.winBackPercent,
        validForDays: automation.winBackValidDays,
      });
      if (!coupon) continue;

      await this.mail.sendWinBack(account.email, {
        name: account.name || 'cliente',
        storeName: tenant.name,
        couponCode: coupon.code,
        discountLabel: CouponAutomationService.describe(coupon),
        storeUrl,
        tone,
      });
      sent += 1;
    }
    if (sent) {
      this.logger.log(`Loja "${tenant.slug}": ${sent} e-mail(s) de reativação.`);
    }
  }

  private async toneOf(): Promise<MailTone | undefined> {
    const settings = await this.settings.getSettings();
    return (settings.theme?.brandTone || undefined) as MailTone | undefined;
  }

  private storeUrlOf(tenant: TenantDocument): string {
    return tenant.customDomain
      ? `https://${tenant.customDomain}`
      : `https://${tenant.slug}.${this.platformDomain}`;
  }
}
