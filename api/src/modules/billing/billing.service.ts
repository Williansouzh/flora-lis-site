import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { currentTenant } from 'src/common/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import { PlanReconciliationService } from '../tenants/plan-reconciliation.service';
import { BillingEventService } from './billing-event.service';
import { PLAN_LABELS, PLAN_LIMITS } from '../tenants/plans';
import { DUNNING_GRACE_DAYS } from '../tenants/schemas/tenant.schema';

interface MpPreapproval {
  id: string;
  status: 'pending' | 'authorized' | 'paused' | 'cancelled' | string;
  external_reference?: string;
  init_point?: string;
}

/**
 * Assinatura do plano Profissional via Mercado Pago Preapproval, cobrada na
 * conta MP da PLATAFORMA (`PLATFORM_MP_ACCESS_TOKEN`) — não confundir com o
 * token MP de cada loja, que recebe os pagamentos dos buquês.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly baseUrl = 'https://api.mercadopago.com';
  private readonly platformToken: string | undefined;
  private readonly proPlanPrice: number;
  private readonly frontendUrl: string;

  constructor(
    private readonly tenants: TenantsService,
    private readonly reconciliation: PlanReconciliationService,
    private readonly events: BillingEventService,
    config: ConfigService,
  ) {
    this.platformToken = config.get<string>('platformMpAccessToken');
    this.proPlanPrice = config.get<number>('proPlanPrice') ?? 9900;
    this.frontendUrl = config.get<string>('frontendUrl') ?? '';
  }

  /** Tabela pública de planos para a landing de vendas. */
  getPublicPlans() {
    return {
      proPlanPrice: this.proPlanPrice,
      plans: PLAN_LIMITS,
      labels: PLAN_LABELS,
    };
  }

  /** Situação do plano da loja atual, para a página "Plano" do painel. */
  async getStatus() {
    const tenant = await this.requireTenant();
    return {
      // `plan` é o contratado; `effectivePlan` é o que vale agora. A página
      // Plano precisa dos dois para dizer "Grátis, testando o Profissional".
      plan: tenant.plan,
      effectivePlan: tenant.effectivePlan,
      planLabel: PLAN_LABELS[tenant.effectivePlan],
      planActivatedAt: tenant.planActivatedAt,
      limits: PLAN_LIMITS[tenant.effectivePlan],
      proPlanPrice: this.proPlanPrice,
      billingEnabled: Boolean(this.platformToken),
      hasActiveSubscription: Boolean(tenant.mpPreapprovalId),
      // Teste gratuito. Os dias restantes são calculados AQUI e não no cliente:
      // `Date.now()` durante o render é impuro e produz UI instável.
      inTrial: tenant.inTrial,
      trialEndsAt: tenant.trialEndsAt,
      trialDaysLeft: tenant.trialEndsAt
        ? Math.max(
            0,
            Math.ceil((tenant.trialEndsAt.getTime() - Date.now()) / 86_400_000),
          )
        : null,
      // Inadimplência: dias restantes até o rebaixamento automático.
      pastDueSince: tenant.pastDueSince,
      graceDaysLeft: tenant.pastDueSince
        ? Math.max(
            0,
            DUNNING_GRACE_DAYS -
              Math.floor(
                (Date.now() - tenant.pastDueSince.getTime()) / 86_400_000,
              ),
          )
        : null,
    };
  }

  /** Cria a assinatura pro e devolve a URL de checkout do MP. */
  async createUpgrade(payerEmail: string): Promise<{ checkoutUrl: string }> {
    if (!this.platformToken) {
      throw new BadRequestException(
        'Assinaturas indisponíveis no momento — contate o suporte da plataforma.',
      );
    }
    const tenant = await this.requireTenant();
    // Compara com `plan` (o contratado), não com `effectivePlan`: quem está no
    // teste gratuito PRECISA conseguir assinar — é o objetivo do trial.
    if (tenant.plan === 'pro') {
      throw new BadRequestException('Esta loja já está no plano Profissional.');
    }

    const payload = {
      reason: `Plano Profissional — ${tenant.name}`,
      external_reference: tenant.id as string,
      payer_email: payerEmail,
      back_url: `${this.frontendUrl}/admin/plano`,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: this.proPlanPrice / 100,
        currency_id: 'BRL',
      },
    };

    const res = await fetch(`${this.baseUrl}/preapproval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.platformToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as MpPreapproval & { message?: string };

    if (!res.ok || !data.init_point) {
      this.logger.error('MP preapproval error', data);
      throw new BadRequestException(
        data.message ?? 'Erro ao iniciar a assinatura. Tente novamente.',
      );
    }

    await this.tenants.update(tenant.id as string, { mpPreapprovalId: data.id });
    return { checkoutUrl: data.init_point };
  }

  /**
   * Cancela a assinatura no MP e rebaixa para o plano Grátis imediatamente.
   * Lojas promovidas manualmente (sem preapproval) são geridas pela
   * plataforma — o cancelamento self-service não se aplica.
   */
  async cancelSubscription(): Promise<void> {
    const tenant = await this.requireTenant();
    if (tenant.plan !== 'pro') {
      throw new BadRequestException('Esta loja já está no plano Grátis.');
    }
    if (!tenant.mpPreapprovalId || !this.platformToken) {
      throw new BadRequestException(
        'Seu plano é gerenciado pela plataforma — fale com o suporte para alterá-lo.',
      );
    }

    const res = await fetch(`${this.baseUrl}/preapproval/${tenant.mpPreapprovalId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.platformToken}`,
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });
    const data = (await res.json().catch(() => ({}))) as MpPreapproval & {
      message?: string;
    };

    // 404/já cancelada no MP: o estado local é a única coisa a corrigir.
    if (!res.ok && res.status !== 404 && data.status !== 'cancelled') {
      this.logger.error(`MP cancel preapproval ${tenant.mpPreapprovalId} falhou`, data);
      throw new BadRequestException(
        data.message ?? 'Não foi possível cancelar agora. Tente novamente.',
      );
    }

    await this.tenants.setPlan(tenant.id as string, 'free', null);
    await this.reconciliation.reconcileToFree(tenant);
    await this.events.record(tenant, 'subscription_canceled');
    this.logger.log(`Loja "${tenant.slug}" cancelou a assinatura Profissional.`);
  }

  /**
   * Webhook de assinaturas: consulta o preapproval e sincroniza o plano.
   * `external_reference` = id do tenant.
   */
  async handlePreapprovalNotification(preapprovalId: string): Promise<void> {
    if (!this.platformToken) return;

    const res = await fetch(`${this.baseUrl}/preapproval/${preapprovalId}`, {
      headers: { Authorization: `Bearer ${this.platformToken}` },
    });
    if (!res.ok) {
      this.logger.error(`MP preapproval ${preapprovalId}: consulta falhou (${res.status}).`);
      return;
    }
    const data = (await res.json()) as MpPreapproval;

    const tenant =
      (data.external_reference && (await this.tenants.findById(data.external_reference))) ||
      (await this.tenants.findByPreapprovalId(preapprovalId));
    if (!tenant) {
      this.logger.warn(`MP preapproval ${preapprovalId}: nenhum tenant correspondente.`);
      return;
    }

    if (data.status === 'authorized') {
      if (tenant.plan !== 'pro') {
        await this.tenants.setPlan(tenant.id as string, 'pro', preapprovalId);
        await this.events.record(tenant, 'subscription_activated', this.proPlanPrice);
        this.logger.log(`Loja "${tenant.slug}" ativou o plano Profissional.`);
      } else if (tenant.pastDueSince) {
        // Pagamento voltou a passar dentro da graça — encerra a inadimplência.
        await this.tenants.clearPastDue(tenant.id as string);
        await this.events.record(tenant, 'payment_recovered', this.proPlanPrice);
        this.logger.log(`Loja "${tenant.slug}" regularizou a assinatura.`);
      }
      return;
    }

    /*
     * Cobrança falhou. NÃO rebaixamos aqui: a loja entra em inadimplência e
     * mantém os recursos do pro pelo período de graça, recebendo avisos. Um
     * cartão vencido não pode derrubar o gateway de pagamento da floricultura
     * no meio do Dia das Mães — isso é churn involuntário, não uma decisão do
     * cliente. Quem rebaixa de fato é o `BillingDunningService` no vencimento.
     */
    if (
      (data.status === 'cancelled' || data.status === 'paused') &&
      tenant.plan === 'pro' &&
      !tenant.pastDueSince
    ) {
      await this.tenants.markPastDue(tenant.id as string);
      await this.events.record(tenant, 'payment_failed');
      this.logger.warn(
        `Loja "${tenant.slug}": assinatura ${data.status} — início do período de graça.`,
      );
    }
  }

  /** Histórico de cobrança da loja atual (página Plano). */
  async history() {
    return { events: await this.events.list() };
  }

  private async requireTenant() {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return tenant;
  }
}
