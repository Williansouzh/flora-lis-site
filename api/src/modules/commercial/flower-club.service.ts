import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { FinanceService } from '../finance/finance.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  FlowerSubscription,
  FlowerSubscriptionDocument,
  FlowerSubscriptionPlan,
  FlowerSubscriptionPlanDocument,
} from './schemas/commercial.schema';

const LOCK = 'commercial:flower-club';
const LOCK_TTL_MS = 20 * 60_000;

/** Dias que cada frequência avança. */
const CYCLE_DAYS: Record<string, number> = {
  weekly: 7,
  biweekly: 14,
  monthly: 30,
};

export interface ClubMetrics {
  activeSubscribers: number;
  /** Receita recorrente mensal, em centavos (semanal e quinzenal normalizados). */
  mrrCents: number;
  /** Cancelamentos nos últimos 30 dias sobre a base do início do período. */
  churnRate: number;
  /** Ciclos médios por assinante — proxy direto do tempo de casa. */
  averageCycles: number;
}

/**
 * Motor de recorrência do Clube das Flores.
 *
 * O que ele faz: a cada dia, encontra as assinaturas ativas cujo ciclo venceu,
 * **gera o recebível daquele ciclo** e avança a próxima entrega. A reivindicação
 * do ciclo é uma escrita condicional na data — duas réplicas rodando o mesmo
 * tick não geram cobrança dupla, e um tick perdido é recuperado no dia seguinte
 * porque a condição continua verdadeira.
 *
 * O que ele NÃO faz, e é preciso dizer com todas as letras: **não cobra o
 * cartão sozinho.** Cobrança automática recorrente exige a API de assinaturas
 * do gateway (pre-approval no Mercado Pago), que este sistema ainda não
 * integra. O ciclo vira um recebível "agendado" no módulo financeiro, e a loja
 * cobra pelo trilho que já usa — que é exatamente como uma floricultura pequena
 * opera hoje. Ver `docs/FIDELIZACAO.md` para o desenho da cobrança automática.
 */
@Injectable()
export class FlowerClubService {
  private readonly logger = new Logger(FlowerClubService.name);

  constructor(
    @InjectModel(FlowerSubscription.name)
    private readonly subscriptions: Model<FlowerSubscriptionDocument>,
    @InjectModel(FlowerSubscriptionPlan.name)
    private readonly plans: Model<FlowerSubscriptionPlanDocument>,
    private readonly finance: FinanceService,
    private readonly tenants: TenantsService,
    private readonly locks: CronLockService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async runCycles(): Promise<void> {
    await this.locks.run(LOCK, LOCK_TTL_MS, async () => {
      for (const tenant of await this.tenants.listActive()) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const processed = await this.processDueCycles();
            if (processed) {
              this.logger.log(
                `Loja "${tenant.slug}": ${processed} ciclo(s) de assinatura gerado(s).`,
              );
            }
          });
        } catch (err) {
          this.logger.error(
            `Ciclos do clube falharam para a loja "${tenant.slug}"`,
            err as Error,
          );
        }
      }
    });
  }

  /** Público para acionamento operacional e testes. */
  async processDueCycles(now = new Date(), limit = 200): Promise<number> {
    const due = await this.subscriptions
      .find({ status: 'active', nextDeliveryAt: { $ne: null, $lte: now } })
      .sort({ nextDeliveryAt: 1 })
      .limit(limit)
      .exec();

    let processed = 0;
    for (const subscription of due) {
      const plan = await this.plans.findById(subscription.planId).exec();
      if (!plan) {
        this.logger.warn(
          `Assinatura ${subscription.id as string} aponta para um plano inexistente; ciclo ignorado.`,
        );
        continue;
      }

      const cycleAt = subscription.nextDeliveryAt as Date;
      const next = new Date(
        cycleAt.getTime() +
          (CYCLE_DAYS[plan.frequency] ?? 30) * 24 * 60 * 60 * 1000,
      );

      /*
       * Reivindica o ciclo antes de gerar qualquer cobrança. A condição inclui
       * a data exata, então quem perde a corrida não avança nada — e quem
       * ganha é o único a emitir o recebível.
       */
      const claimed = await this.subscriptions
        .updateOne(
          { _id: subscription._id, nextDeliveryAt: cycleAt, status: 'active' },
          {
            $set: { nextDeliveryAt: next, lastCycleAt: cycleAt },
            $inc: { cyclesCount: 1 },
          },
        )
        .exec();
      if (claimed.modifiedCount !== 1) continue;

      try {
        await this.finance.ensureSubscriptionReceivable(
          subscription,
          plan,
          this.cycleKeyOf(cycleAt),
        );
        processed += 1;
      } catch (err) {
        // Devolve o ciclo: sem isto, uma falha do financeiro pularia uma
        // cobrança para sempre — a loja entregaria de graça.
        await this.subscriptions
          .updateOne(
            { _id: subscription._id, nextDeliveryAt: next },
            {
              $set: { nextDeliveryAt: cycleAt, lastCycleAt: subscription.lastCycleAt },
              $inc: { cyclesCount: -1 },
            },
          )
          .exec();
        throw err;
      }
    }
    return processed;
  }

  /**
   * MRR, churn e ciclos médios da loja atual.
   *
   * O MRR normaliza a frequência: uma assinatura semanal de R$ 29 vale
   * R$ 125,71/mês, não R$ 29 — somar preços de planos com periodicidades
   * diferentes é o erro que faz o lojista achar que fatura um quarto do que
   * fatura.
   */
  async metrics(now = new Date()): Promise<ClubMetrics> {
    const [plans, active] = await Promise.all([
      this.plans.find().lean().exec(),
      this.subscriptions.find({ status: 'active' }).lean().exec(),
    ]);
    const priceByPlan = new Map(
      plans.map((plan) => [String(plan._id), { price: plan.price, frequency: plan.frequency }]),
    );

    let mrrCents = 0;
    let cycles = 0;
    for (const subscription of active) {
      const plan = priceByPlan.get(subscription.planId);
      const price = subscription.priceCents || plan?.price || 0;
      const days = CYCLE_DAYS[plan?.frequency ?? 'monthly'] ?? 30;
      mrrCents += Math.round((price * 30) / days);
      cycles += subscription.cyclesCount ?? 0;
    }

    const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const churned = await this.subscriptions.countDocuments({
      status: 'canceled',
      canceledAt: { $gte: since },
    });
    const baseAtStart = active.length + churned;

    return {
      activeSubscribers: active.length,
      mrrCents,
      churnRate: baseAtStart > 0 ? Number((churned / baseAtStart).toFixed(4)) : 0,
      averageCycles: active.length
        ? Number((cycles / active.length).toFixed(2))
        : 0,
    };
  }

  /** Chave do ciclo: data exata, para semanal e quinzenal não colidirem. */
  private cycleKeyOf(cycleAt: Date): string {
    return cycleAt.toISOString().slice(0, 10);
  }
}
