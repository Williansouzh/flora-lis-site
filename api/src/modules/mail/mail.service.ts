import { Injectable } from '@nestjs/common';
import { currentTenant } from 'src/common/tenant-context';
import {
  readerContext,
  type LocaleContext,
} from 'src/common/i18n/locale-context';
import { isSupportedLocale } from 'src/common/i18n/locales';
import { MailTransport } from './mail.transport';
import { RecipientLocaleService } from './recipient-locale.service';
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
  type BouquetPreviewData,
  bouquetPreviewTemplate,
  type CustomOrderRequestData,
  customOrderRequestTemplate,
  type OrderConfirmationData,
  type OrderStatusData,
  orderConfirmationTemplate,
  orderStatusTemplate,
  otpTemplate,
  passwordResetTemplate,
  stockAlertTemplate,
} from './mail-transactional.templates';

@Injectable()
export class MailService {
  constructor(
    private readonly transport: MailTransport,
    private readonly recipients: RecipientLocaleService,
  ) {}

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

  /**
   * Contexto de um envio: idioma DE QUEM VAI LER, moeda e fuso DA LOJA.
   *
   * `locale` é opcional e, quando ausente, cai no idioma padrão da loja — que
   * é o certo para e-mail dirigido à própria loja (alerta de estoque, aviso de
   * pedido personalizado). Para e-mail dirigido a um CLIENTE, quem chama passa
   * a preferência dele: o envio pode acontecer horas depois, por um cron, sem
   * request nenhum de quem vai ler.
   */
  private context(locale?: string | null): LocaleContext {
    return readerContext(isSupportedLocale(locale) ? locale : null);
  }

  /**
   * Contexto de um e-mail dirigido a um COMPRADOR.
   *
   * A preferência explícita de quem chama ganha — ela costuma vir de um
   * documento já carregado, e refazer a consulta seria desperdício. Sem ela, a
   * busca acontece aqui, uma vez, em vez de em cada cron que envia e-mail.
   */
  private async customerContext(
    to: string,
    locale?: string | null,
  ): Promise<LocaleContext> {
    if (isSupportedLocale(locale)) return this.context(locale);
    return this.context(await this.recipients.forCustomer(to));
  }

  /** Idem, para e-mail dirigido a quem OPERA o painel. */
  private async operatorContext(
    to: string,
    locale?: string | null,
  ): Promise<LocaleContext> {
    if (isSupportedLocale(locale)) return this.context(locale);
    return this.context(await this.recipients.forOperator(to));
  }

  async sendOtp(
    to: string,
    name: string,
    code: string,
    locale?: string | null,
  ): Promise<void> {
    const message = otpTemplate(
      await this.customerContext(to, locale),
      name,
      code,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  async sendOrderConfirmation(
    to: string,
    orderData: OrderConfirmationData,
    throwOnFailure = false,
    locale?: string | null,
  ): Promise<void> {
    const message = orderConfirmationTemplate(
      await this.customerContext(to, locale),
      orderData,
    );
    await this.transport.send(
      to,
      message.subject,
      message.html,
      throwOnFailure,
    );
  }

  async sendOrderStatusChanged(
    to: string,
    orderData: OrderStatusData,
    throwOnFailure = false,
    locale?: string | null,
  ): Promise<void> {
    const message = orderStatusTemplate(
      await this.customerContext(to, locale),
      orderData,
    );
    await this.transport.send(
      to,
      message.subject,
      message.html,
      throwOnFailure,
    );
  }

  /** Foto do buquê pronto para o comprador aprovar antes do despacho. */
  async sendBouquetPreview(
    to: string,
    data: BouquetPreviewData,
    throwOnFailure = false,
    locale?: string | null,
  ): Promise<void> {
    const message = bouquetPreviewTemplate(
      await this.customerContext(to, locale),
      data,
    );
    await this.transport.send(
      to,
      message.subject,
      message.html,
      throwOnFailure,
    );
  }

  async sendStockAlert(
    to: string,
    lots: { productName: string; quantity: number; expiresAt: Date }[],
  ): Promise<void> {
    // Dirigido à LOJA: idioma dela, não de um cliente.
    const message = stockAlertTemplate(this.context(), lots);
    await this.transport.send(to, message.subject, message.html);
  }

  /** Avisa a loja (email de alerta configurado) sobre um pedido personalizado novo. */
  async sendCustomOrderRequest(
    to: string,
    data: CustomOrderRequestData,
  ): Promise<void> {
    // Dirigido à LOJA.
    const message = customOrderRequestTemplate(this.context(), data);
    await this.transport.send(to, message.subject, message.html);
  }

  async sendPasswordReset(
    to: string,
    name: string,
    link: string,
    locale?: string | null,
  ): Promise<void> {
    const message = passwordResetTemplate(
      await this.operatorContext(to, locale),
      name,
      link,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  // ── Cobrança da plataforma (régua de dunning e teste gratuito) ────────────
  // Estes e-mails falam da ASSINATURA DA LOJA com a plataforma, não de um
  // pedido — por isso citam a loja em terceira pessoa e sempre levam ao painel.

  /** Cobrança falhou: a loja está no período de graça e pode perder recursos. */
  async sendPaymentFailed(
    to: string,
    p: {
      /** Idioma de quem VAI LER: o lojista, ou o comprador no carrinho abandonado. */
      locale?: string | null;
      name: string;
      storeName: string;
      daysLeft: number;
      billingUrl: string;
    },
  ): Promise<void> {
    const message = paymentFailedTemplate(
      await this.operatorContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Fim do período de graça: recursos do plano pago foram removidos. */
  async sendPlanDowngraded(
    to: string,
    p: {
      /** Idioma de quem VAI LER: o lojista, ou o comprador no carrinho abandonado. */
      locale?: string | null;
      name: string;
      storeName: string;
      billingUrl: string;
    },
  ): Promise<void> {
    const message = planDowngradedTemplate(
      await this.operatorContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Teste gratuito perto do fim. */
  async sendTrialEnding(
    to: string,
    p: {
      /** Idioma de quem VAI LER: o lojista, ou o comprador no carrinho abandonado. */
      locale?: string | null;
      name: string;
      storeName: string;
      daysLeft: number;
      billingUrl: string;
    },
  ): Promise<void> {
    const message = trialEndingTemplate(
      await this.operatorContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Boas-vindas logo após criar a loja. */
  async sendWelcome(
    to: string,
    p: {
      /** Idioma de quem VAI LER: o lojista, ou o comprador no carrinho abandonado. */
      locale?: string | null;
      name: string;
      storeName: string;
      setupUrl: string;
    },
  ): Promise<void> {
    const message = welcomeTemplate(
      await this.operatorContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Lembrete de pagamento para um pedido não pago (carrinho abandonado). */
  async sendCartRecovery(
    to: string,
    p: {
      /** Idioma de quem VAI LER: o lojista, ou o comprador no carrinho abandonado. */
      locale?: string | null;
      name: string;
      storeName: string;
      orderUrl: string;
      couponCode?: string;
      couponLabel?: string;
    },
  ): Promise<void> {
    const message = cartRecoveryTemplate(
      await this.customerContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Lembrete para quem criou a loja mas não concluiu a configuração. */
  async sendOnboardingNudge(
    to: string,
    p: {
      /** Idioma de quem VAI LER: o lojista, ou o comprador no carrinho abandonado. */
      locale?: string | null;
      name: string;
      storeName: string;
      setupUrl: string;
    },
  ): Promise<void> {
    const message = onboardingNudgeTemplate(
      await this.operatorContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  // ── Fidelização ──────────────────────────────────────────────────────────
  // Falam com o COMPRADOR, não com o lojista. Todos aceitam o tom da marca:
  // uma loja de flores fúnebres não pode receber a mesma voz de uma loja de
  // buquês de namoro (ver `mail-loyalty.templates.ts`).

  /** Convite para avaliar, alguns dias após a entrega. */
  async sendReviewInvite(to: string, p: ReviewInviteData): Promise<void> {
    const message = reviewInviteTemplate(
      await this.customerContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Aviso de cashback prestes a expirar. */
  async sendCashbackExpiring(
    to: string,
    p: CashbackExpiringData,
  ): Promise<void> {
    const message = cashbackExpiringTemplate(
      await this.customerContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Promoção de nível no programa de fidelidade. */
  async sendTierReached(to: string, p: TierReachedData): Promise<void> {
    const message = tierReachedTemplate(
      await this.customerContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Lembrete de uma ocasião cadastrada pelo cliente. */
  async sendOccasionReminder(
    to: string,
    p: OccasionReminderData,
  ): Promise<void> {
    const message = occasionReminderTemplate(
      await this.customerContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }

  /** Reativação de cliente inativo. */
  async sendWinBack(to: string, p: WinBackData): Promise<void> {
    const message = winBackTemplate(
      await this.customerContext(to, p.locale),
      p,
    );
    await this.transport.send(to, message.subject, message.html);
  }
}
