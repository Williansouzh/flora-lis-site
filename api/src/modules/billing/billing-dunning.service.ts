import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { tenantStoreOf, runWithTenant } from 'src/common/tenant-context';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { TenantsService } from '../tenants/tenants.service';
import { PlanReconciliationService } from '../tenants/plan-reconciliation.service';
import { BillingEventService } from './billing-event.service';
import {
  DUNNING_GRACE_DAYS,
  type TenantDocument,
} from '../tenants/schemas/tenant.schema';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Nome e TTL do lease que serializa a régua entre réplicas da API. */
const LOCK = 'billing:dunning';
const LOCK_TTL_MS = 15 * 60_000;

/** Em quais dias da inadimplência sai aviso (0 = no mesmo dia da falha). */
const NOTICE_DAYS = [0, 3, 6];

/** Quantos dias antes do fim do teste gratuito sai o aviso. */
const TRIAL_WARN_DAYS = [3, 1];

/** Dias após a criação para lembrar quem não concluiu o onboarding. */
const ONBOARDING_NUDGE_DAYS = 2;

/**
 * Régua de cobrança (dunning) e ciclo de vida do teste gratuito.
 *
 * Roda uma vez por dia. Duas responsabilidades:
 *  1. Inadimplência — avisa nos dias 0/3/6 e, passado o período de graça,
 *     rebaixa a loja para o plano Grátis.
 *  2. Teste gratuito — avisa 3 e 1 dia antes do fim e comunica o encerramento.
 *
 * Rebaixamento nunca acontece por efeito colateral de webhook: fica aqui, num
 * único lugar, para que a data de corte seja auditável.
 */
@Injectable()
export class BillingDunningService {
  private readonly logger = new Logger(BillingDunningService.name);
  private readonly frontendUrl: string;
  private readonly platformDomain: string;

  constructor(
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly reconciliation: PlanReconciliationService,
    private readonly events: BillingEventService,
    private readonly locks: CronLockService,
    config: ConfigService,
  ) {
    this.frontendUrl = config.get<string>('frontendUrl') ?? '';
    this.platformDomain = config.get<string>('platformDomain') ?? 'floraelis.com.br';
  }

  // Lock distribuído: só uma réplica roda a régua por dia. Sem ele, avisos de
  // trial (sem contador de idempotência) e o downgrade sairiam em duplicado.
  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async run(): Promise<void> {
    await this.locks.run(LOCK, LOCK_TTL_MS, async () => {
      await this.processPastDue();
      await this.processTrials();
      await this.processOnboardingNudges();
    });
  }

  /** Um lembrete, uma vez, para quem criou a loja e não terminou o setup. */
  private async processOnboardingNudges(): Promise<void> {
    const tenants = await this.tenants.listNeedingOnboardingNudge(
      ONBOARDING_NUDGE_DAYS,
    );
    for (const tenant of tenants) {
      try {
        await this.notifyAdmins(tenant, (email, name) =>
          this.mail.sendOnboardingNudge(email, {
            name,
            storeName: tenant.name,
            setupUrl: this.setupUrl(tenant),
          }),
        );
        await this.tenants.markOnboardingNudged(tenant.id as string);
      } catch (err) {
        this.logger.error(
          `Falha ao enviar lembrete de onboarding da loja "${tenant.slug}"`,
          err as Error,
        );
      }
    }
  }

  /** Avisos e rebaixamento das lojas com cobrança falhando. */
  private async processPastDue(): Promise<void> {
    const tenants = await this.tenants.listPastDue();
    for (const tenant of tenants) {
      try {
        const elapsedDays = Math.floor(
          (Date.now() - (tenant.pastDueSince as Date).getTime()) / DAY_MS,
        );

        if (elapsedDays >= DUNNING_GRACE_DAYS) {
          await this.tenants.setPlan(tenant.id as string, 'free', null);
          await this.reconciliation.reconcileToFree(tenant);
          await this.events.record(tenant, 'downgraded');
          await this.notifyAdmins(tenant, (email, name) =>
            this.mail.sendPlanDowngraded(email, {
              name,
              storeName: tenant.name,
              billingUrl: this.billingUrl(tenant),
            }),
          );
          this.logger.warn(
            `Loja "${tenant.slug}" rebaixada para Grátis após ${elapsedDays} dias de inadimplência.`,
          );
          continue;
        }

        // Um aviso por marco da régua, sem repetir se o cron rodar duas vezes.
        const due = NOTICE_DAYS.filter((d) => d <= elapsedDays).length;
        if (due > tenant.dunningNoticesSent) {
          await this.notifyAdmins(tenant, (email, name) =>
            this.mail.sendPaymentFailed(email, {
              name,
              storeName: tenant.name,
              daysLeft: DUNNING_GRACE_DAYS - elapsedDays,
              billingUrl: this.billingUrl(tenant),
            }),
          );
          await this.tenants.recordDunningNotice(tenant.id as string, due);
        }
      } catch (err) {
        // Uma loja com problema não pode interromper a régua das demais.
        this.logger.error(
          `Falha ao processar inadimplência da loja "${tenant.slug}"`,
          err as Error,
        );
      }
    }
  }

  /** Avisos de fim de teste e encerramento do trial. */
  private async processTrials(): Promise<void> {
    const tenants = await this.tenants.listOnTrial();
    for (const tenant of tenants) {
      try {
        const daysLeft = Math.ceil(
          ((tenant.trialEndsAt as Date).getTime() - Date.now()) / DAY_MS,
        );
        if (!TRIAL_WARN_DAYS.includes(daysLeft)) continue;

        await this.notifyAdmins(tenant, (email, name) =>
          this.mail.sendTrialEnding(email, {
            name,
            storeName: tenant.name,
            daysLeft,
            billingUrl: this.billingUrl(tenant),
          }),
        );
      } catch (err) {
        this.logger.error(
          `Falha ao avisar fim do teste da loja "${tenant.slug}"`,
          err as Error,
        );
      }
    }
  }

  /**
   * Dispara um e-mail para cada admin da loja. `UsersService` é tenant-escopado,
   * então a listagem precisa acontecer dentro do contexto da loja — e o
   * `MailService` usa esse mesmo contexto para assinar com o nome dela.
   */
  private async notifyAdmins(
    tenant: TenantDocument,
    send: (email: string, name: string) => Promise<unknown> | unknown,
  ): Promise<void> {
    await runWithTenant(tenantStoreOf(tenant), async () => {
      const admins = await this.users.findAllInTenant();
      await Promise.all(
        admins
          .filter((u) => u.role === 'master')
          .map((u) => Promise.resolve(send(u.email, u.name)).catch(() => null)),
      );
    });
  }

  /** Link direto para a página de plano NO domínio da loja. */
  private billingUrl(tenant: TenantDocument): string {
    const base = tenant.customDomain
      ? `https://${tenant.customDomain}`
      : this.frontendUrl;
    return `${base}/admin/plano`;
  }

  /** Link para o wizard de configuração no subdomínio da loja. */
  private setupUrl(tenant: TenantDocument): string {
    const base = tenant.customDomain
      ? `https://${tenant.customDomain}`
      : `https://${tenant.slug}.${this.platformDomain}`;
    return `${base}/admin/comecar`;
  }
}
