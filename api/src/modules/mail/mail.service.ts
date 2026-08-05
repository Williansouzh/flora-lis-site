import { Injectable } from '@nestjs/common';
import { currentTenant } from 'src/common/tenant-context';
import { MailTransport } from './mail.transport';
import {
  cartRecoveryTemplate,
  onboardingNudgeTemplate,
  paymentFailedTemplate,
  planDowngradedTemplate,
  trialEndingTemplate,
  welcomeTemplate,
} from './mail-billing.templates';
import {
  type CashbackExpiringData,
  cashbackExpiringTemplate,
  type OccasionReminderData,
  occasionReminderTemplate,
  type ReviewInviteData,
  reviewInviteTemplate,
  type TierReachedData,
  tierReachedTemplate,
  type WinBackData,
  winBackTemplate,
} from './mail-loyalty.templates';
import {
  type CustomOrderRequestData,
  customOrderRequestTemplate,
  orderConfirmationTemplate,
  orderStatusTemplate,
  otpTemplate,
  passwordResetTemplate,
  stockAlertTemplate,
} from './mail-transactional.templates';

@Injectable()
export class MailService {
  constructor(private readonly transport: MailTransport) {}

  /** True quando o SMTP está configurado e os emails serão realmente enviados. */
  get isEnabled(): boolean {
    return this.transport.isEnabled;
  }

  /**
   * Nome da loja que originou o email, lido do contexto de tenant. Sem isso,
   * clientes de TODAS as lojas receberiam emails assinados "Flora & Lis".
   * O fallback só ocorre fora de um contexto de tenant (não deve acontecer
   * nos fluxos atuais — crons e webhooks abrem o contexto explicitamente).
   */
  private get storeName(): string {
    return currentTenant()?.name ?? 'Sua floricultura';
  }

  async sendOtp(to: string, name: string, code: string): Promise<void> {
    const message = otpTemplate(this.storeName, name, code);
    await this.transport.send(to, message.subject, message.html);
  }

  async sendOrderConfirmation(to: string, orderData: {
    customerName: string;
    orderId: string;
    total: number;
    items: { name: string; quantity: number; unitPrice: number }[];
    accessToken: string;
    frontendUrl: string;
  }, throwOnFailure = false): Promise<void> {
    const message = orderConfirmationTemplate(this.storeName, orderData);
    await this.transport.send(to, message.subject, message.html, throwOnFailure);
  }

  async sendOrderStatusChanged(to: string, orderData: {
    customerName: string;
    orderId: string;
    status: string;
    statusLabel: string;
    accessToken: string;
    frontendUrl: string;
  }, throwOnFailure = false): Promise<void> {
    const message = orderStatusTemplate(this.storeName, orderData);
    await this.transport.send(to, message.subject, message.html, throwOnFailure);
  }

  async sendStockAlert(to: string, lots: { productName: string; quantity: number; expiresAt: Date }[]): Promise<void> {
    const message = stockAlertTemplate(this.storeName, lots);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Avisa a loja (email de alerta configurado) sobre um pedido personalizado novo. */
  async sendCustomOrderRequest(to: string, data: CustomOrderRequestData): Promise<void> {
    const message = customOrderRequestTemplate(this.storeName, data);
    await this.transport.send(to, message.subject, message.html);
  }

  async sendPasswordReset(to: string, name: string, link: string): Promise<void> {
    const message = passwordResetTemplate(this.storeName, name, link);
    await this.transport.send(to, message.subject, message.html);
  }

  // ── Cobrança da plataforma (régua de dunning e teste gratuito) ────────────
  // Estes e-mails falam da ASSINATURA DA LOJA com a plataforma, não de um
  // pedido — por isso citam a loja em terceira pessoa e sempre levam ao painel.

  /** Cobrança falhou: a loja está no período de graça e pode perder recursos. */
  async sendPaymentFailed(
    to: string,
    p: { name: string; storeName: string; daysLeft: number; billingUrl: string },
  ): Promise<void> {
    const message = paymentFailedTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Fim do período de graça: recursos do plano pago foram removidos. */
  async sendPlanDowngraded(
    to: string,
    p: { name: string; storeName: string; billingUrl: string },
  ): Promise<void> {
    const message = planDowngradedTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Teste gratuito perto do fim. */
  async sendTrialEnding(
    to: string,
    p: { name: string; storeName: string; daysLeft: number; billingUrl: string },
  ): Promise<void> {
    const message = trialEndingTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Boas-vindas logo após criar a loja. */
  async sendWelcome(
    to: string,
    p: { name: string; storeName: string; setupUrl: string },
  ): Promise<void> {
    const message = welcomeTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Lembrete de pagamento para um pedido não pago (carrinho abandonado). */
  async sendCartRecovery(
    to: string,
    p: {
      name: string;
      storeName: string;
      orderUrl: string;
      couponCode?: string;
      couponLabel?: string;
    },
  ): Promise<void> {
    const message = cartRecoveryTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Lembrete para quem criou a loja mas não concluiu a configuração. */
  async sendOnboardingNudge(
    to: string,
    p: { name: string; storeName: string; setupUrl: string },
  ): Promise<void> {
    const message = onboardingNudgeTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  // ── Fidelização ──────────────────────────────────────────────────────────
  // Falam com o COMPRADOR, não com o lojista. Todos aceitam o tom da marca:
  // uma loja de flores fúnebres não pode receber a mesma voz de uma loja de
  // buquês de namoro (ver `mail-loyalty.templates.ts`).

  /** Convite para avaliar, alguns dias após a entrega. */
  async sendReviewInvite(to: string, p: ReviewInviteData): Promise<void> {
    const message = reviewInviteTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Aviso de cashback prestes a expirar. */
  async sendCashbackExpiring(to: string, p: CashbackExpiringData): Promise<void> {
    const message = cashbackExpiringTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Promoção de nível no programa de fidelidade. */
  async sendTierReached(to: string, p: TierReachedData): Promise<void> {
    const message = tierReachedTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Lembrete de uma ocasião cadastrada pelo cliente. */
  async sendOccasionReminder(to: string, p: OccasionReminderData): Promise<void> {
    const message = occasionReminderTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Reativação de cliente inativo. */
  async sendWinBack(to: string, p: WinBackData): Promise<void> {
    const message = winBackTemplate(p);
    await this.transport.send(to, message.subject, message.html);
  }
}
