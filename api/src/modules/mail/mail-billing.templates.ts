import type { LocaleContext } from 'src/common/i18n/locale-context';
import { billingButton, billingShell, escapeHtml } from './mail-template.utils';

export interface MailTemplate {
  subject: string;
  html: string;
}

/*
 * Estes e-mails são de CICLO DE VIDA da conta, e quem os lê é o lojista — por
 * isso o `ctx` vem do `locale` dele, não do request nem do comprador. A única
 * exceção é `cartRecoveryTemplate`, que escreve para quem abandonou o carrinho
 * e por isso recebe o contexto do CLIENTE.
 *
 * `p.storeName` continua chegando por parâmetro em vez de sair de
 * `ctx.storeName`: a fila de dunning monta a mensagem fora do contexto da
 * loja, com o tenant carregado à mão.
 */
type BillingBase = { name: string; storeName: string; billingUrl: string };
type SetupBase = { name: string; storeName: string; setupUrl: string };

const heading = (ctx: LocaleContext, name: string) =>
  `<h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${escapeHtml(
    ctx.t('billing.greeting', { name }),
  )}</h1>`;

const paragraph = (html: string, gap = 20) =>
  `<p style="color:#5a4a42;font-size:15px;margin:0 0 ${gap}px">${html}</p>`;

const template = (subject: string, inner: string): MailTemplate => ({
  subject,
  html: billingShell(inner),
});

export function paymentFailedTemplate(
  ctx: LocaleContext,
  p: BillingBase & { daysLeft: number },
): MailTemplate {
  const deadline = ctx.t('billing.paymentFailed.deadline', {
    daysLeft: p.daysLeft,
  });
  return template(
    ctx.t('billing.paymentFailed.subject', { store: p.storeName }),
    `
    ${heading(ctx, p.name)}
    ${paragraph(ctx.t.html('billing.paymentFailed.intro', { store: p.storeName }))}
    ${paragraph(ctx.t.html('billing.paymentFailed.action', { deadline }), 24)}
    ${billingButton(p.billingUrl, ctx.t('billing.paymentFailed.cta'))}`,
  );
}

export function planDowngradedTemplate(
  ctx: LocaleContext,
  p: BillingBase,
): MailTemplate {
  return template(
    ctx.t('billing.planDowngraded.subject', { store: p.storeName }),
    `
    ${heading(ctx, p.name)}
    ${paragraph(ctx.t.html('billing.planDowngraded.intro', { store: p.storeName }))}
    ${paragraph(ctx.t.html('billing.planDowngraded.reassurance'), 24)}
    ${billingButton(p.billingUrl, ctx.t('billing.planDowngraded.cta'))}`,
  );
}

export function trialEndingTemplate(
  ctx: LocaleContext,
  p: BillingBase & { daysLeft: number },
): MailTemplate {
  const when = ctx.t('billing.trialEnding.when', { daysLeft: p.daysLeft });
  return template(
    ctx.t('billing.trialEnding.subject', { when }),
    `
    ${heading(ctx, p.name)}
    ${paragraph(ctx.t.html('billing.trialEnding.intro', { store: p.storeName, when }))}
    ${paragraph(ctx.t.html('billing.trialEnding.action'), 24)}
    ${billingButton(p.billingUrl, ctx.t('billing.trialEnding.cta'))}`,
  );
}

export function welcomeTemplate(
  ctx: LocaleContext,
  p: SetupBase,
): MailTemplate {
  return template(
    ctx.t('billing.welcome.subject', { store: p.storeName }),
    `
    ${heading(ctx, p.name)}
    ${paragraph(ctx.t.html('billing.welcome.intro', { store: p.storeName }))}
    ${paragraph(ctx.t.html('billing.welcome.steps'), 24)}
    ${billingButton(p.setupUrl, ctx.t('billing.welcome.cta'))}`,
  );
}

/**
 * Recuperação de pedido não pago. `couponCode` é opcional de propósito: o
 * primeiro lembrete costuma bastar, e queimar desconto em quem ia pagar de
 * qualquer jeito é margem jogada fora. Quando a loja opta por incentivar, o
 * cupom entra aqui — pessoal e de uso único (ver `CouponAutomationService`).
 */
export function cartRecoveryTemplate(
  ctx: LocaleContext,
  p: {
    name: string;
    storeName: string;
    orderUrl: string;
    couponCode?: string;
    couponLabel?: string;
  },
): MailTemplate {
  /*
   * Duas mensagens em vez de uma com o rótulo concatenado: o parêntese e a
   * ordem das partes mudam de idioma para idioma, e emendá-los em código
   * tiraria essa escolha de quem traduz.
   */
  const incentive = !p.couponCode
    ? ''
    : paragraph(
        ctx.t.html(
          p.couponLabel
            ? 'billing.cartRecovery.incentiveWithLabel'
            : 'billing.cartRecovery.incentive',
          { code: p.couponCode, label: p.couponLabel ?? '' },
        ),
        24,
      );

  return template(
    ctx.t('billing.cartRecovery.subject', { store: p.storeName }),
    `
    ${heading(ctx, p.name)}
    ${paragraph(ctx.t.html('billing.cartRecovery.intro', { store: p.storeName }))}
    ${incentive}
    ${billingButton(p.orderUrl, ctx.t('billing.cartRecovery.cta'))}`,
  );
}

export function onboardingNudgeTemplate(
  ctx: LocaleContext,
  p: SetupBase,
): MailTemplate {
  return template(
    ctx.t('billing.onboardingNudge.subject', { store: p.storeName }),
    `
    ${heading(ctx, p.name)}
    ${paragraph(ctx.t.html('billing.onboardingNudge.intro', { store: p.storeName }), 24)}
    ${billingButton(p.setupUrl, ctx.t('billing.onboardingNudge.cta'))}`,
  );
}
