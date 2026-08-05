import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { MailService } from '../mail/mail.service';
import type { MailTone } from '../mail/mail-loyalty.templates';
import { SettingsService } from '../settings/settings.service';
import { TenantsService } from '../tenants/tenants.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';
import { LoyaltyLedgerService } from './loyalty-ledger.service';
import { LoyaltyProgramService } from './loyalty-program.service';
import {
  LoyaltyAccount,
  LoyaltyAccountDocument,
} from './schemas/loyalty-account.schema';
import {
  LoyaltyEntry,
  LoyaltyEntryDocument,
} from './schemas/loyalty-entry.schema';

/** Dias de antecedência do aviso de vencimento. */
const WARN_DAYS = 7;

const EXPIRE_LOCK = 'loyalty:expire';
const WARN_LOCK = 'loyalty:expiry-warning';
const LOCK_TTL_MS = 20 * 60_000;

/**
 * Ciclo de vida do saldo: avisa antes de vencer, e vence o que passou do prazo.
 *
 * A ordem importa e por isso são dois crons separados, em horários diferentes:
 * avisar às 9h e expirar às 3h evita o caso em que o mesmo tick avisa e mata o
 * saldo no mesmo minuto — que é como se transforma um lembrete útil numa
 * reclamação no Procon.
 */
@Injectable()
export class LoyaltyExpiryService {
  private readonly logger = new Logger(LoyaltyExpiryService.name);
  private readonly platformDomain: string;

  constructor(
    @InjectModel(LoyaltyEntry.name)
    private readonly entries: Model<LoyaltyEntryDocument>,
    @InjectModel(LoyaltyAccount.name)
    private readonly accounts: Model<LoyaltyAccountDocument>,
    private readonly ledger: LoyaltyLedgerService,
    private readonly programs: LoyaltyProgramService,
    private readonly tenants: TenantsService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly locks: CronLockService,
    config: ConfigService,
  ) {
    this.platformDomain =
      config.get<string>('platformDomain') ?? 'floraelis.com.br';
  }

  /** Expira os lotes vencidos de todas as lojas. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async expire(): Promise<void> {
    await this.locks.run(EXPIRE_LOCK, LOCK_TTL_MS, async () => {
      for (const tenant of await this.tenants.listActive()) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const program = await this.programs.getActive();
            if (!program) return;
            const expired = await this.ledger.expireDue();
            if (expired) {
              this.logger.log(
                `Loja "${tenant.slug}": ${expired} lote(s) de saldo expirado(s).`,
              );
            }
          });
        } catch (err) {
          this.logger.error(
            `Expiração de fidelidade falhou para a loja "${tenant.slug}"`,
            err as Error,
          );
        }
      }
    });
  }

  /** Avisa quem tem saldo vencendo nos próximos dias. */
  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async warnExpiring(): Promise<void> {
    await this.locks.run(WARN_LOCK, LOCK_TTL_MS, async () => {
      for (const tenant of await this.tenants.listActive()) {
        try {
          await runWithTenant(tenantStoreOf(tenant), () =>
            this.warnTenant(tenant),
          );
        } catch (err) {
          this.logger.error(
            `Aviso de expiração falhou para a loja "${tenant.slug}"`,
            err as Error,
          );
        }
      }
    });
  }

  private async warnTenant(tenant: TenantDocument): Promise<void> {
    const program = await this.programs.getActive();
    if (!program || program.cashbackExpiryDays <= 0) return;

    const now = new Date();
    const until = new Date(now.getTime() + WARN_DAYS * 24 * 60 * 60 * 1000);
    /*
     * Janela de UM dia dentro do horizonte de aviso. Sem ela, o mesmo cliente
     * receberia o e-mail todos os dias durante uma semana — a diferença entre
     * um lembrete e um incômodo é a frequência.
     */
    const windowStart = new Date(until.getTime() - 24 * 60 * 60 * 1000);
    const lots = await this.entries
      .find({
        kind: 'cashback',
        remaining: { $gt: 0 },
        expiresAt: { $gt: windowStart, $lte: until },
      })
      .limit(500)
      .exec();
    if (lots.length === 0) return;

    const byAccount = new Map<string, number>();
    for (const lot of lots) {
      const key = String(lot.accountId);
      byAccount.set(key, (byAccount.get(key) ?? 0) + lot.remaining);
    }

    const tone = await this.toneOf();
    const storeUrl = this.storeUrlOf(tenant);
    let sent = 0;
    for (const [accountId, amount] of byAccount) {
      if (amount < program.cashbackMinRedemption) continue;
      const account = await this.accounts.findById(accountId).exec();
      if (!account?.email || !account.optInAt) continue;
      await this.mail.sendCashbackExpiring(account.email, {
        name: account.name || 'cliente',
        storeName: tenant.name,
        amountCents: amount,
        daysLeft: WARN_DAYS,
        storeUrl,
        tone,
      });
      sent += 1;
    }
    if (sent) {
      this.logger.log(`Loja "${tenant.slug}": ${sent} aviso(s) de saldo a vencer.`);
    }
  }

  /** Tom da marca configurado na loja — `undefined` cai no padrão do template. */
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
