import { billingButton, billingShell, escapeHtml } from './mail-template.utils';

export interface MailTemplate { subject: string; html: string }
type BillingBase = { name: string; storeName: string; billingUrl: string };
type SetupBase = { name: string; storeName: string; setupUrl: string };

const heading = (name: string) => `<h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${escapeHtml(name)}</h1>`;
const store = (name: string) => escapeHtml(name);
const template = (subject: string, inner: string): MailTemplate => ({ subject, html: billingShell(inner) });

export function paymentFailedTemplate(p: BillingBase & { daysLeft: number }): MailTemplate {
  const deadline = p.daysLeft <= 1 ? 'ainda hoje' : `nos próximos ${p.daysLeft} dias`;
  return template(`⚠️ Não conseguimos renovar o plano de ${p.storeName}`, `
    ${heading(p.name)}
    <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">A cobrança do plano <strong>Profissional</strong> de
      <strong>${store(p.storeName)}</strong> não foi aprovada. Pode ter sido um cartão vencido ou sem limite — acontece.</p>
    <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Sua loja continua funcionando normalmente. Atualize o pagamento
      <strong>${deadline}</strong> para não perder o gateway de pagamento, o domínio próprio e o catálogo ilimitado.</p>
    ${billingButton(p.billingUrl, 'Atualizar pagamento')}`);
}

export function planDowngradedTemplate(p: BillingBase): MailTemplate {
  return template(`O plano de ${p.storeName} voltou para o Grátis`, `
    ${heading(p.name)}
    <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">Como não conseguimos renovar a assinatura,
      <strong>${store(p.storeName)}</strong> voltou ao plano <strong>Grátis</strong>.</p>
    <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Sua loja, seus produtos e seus pedidos continuam no ar — nada foi apagado.
      O que saiu foram os recursos do Profissional. Reative quando quiser, em um clique.</p>
    ${billingButton(p.billingUrl, 'Reativar o Profissional')}`);
}

export function trialEndingTemplate(p: BillingBase & { daysLeft: number }): MailTemplate {
  const when = p.daysLeft <= 1 ? 'amanhã' : `em ${p.daysLeft} dias`;
  return template(`Seu teste do Profissional termina ${when}`, `
    ${heading(p.name)}
    <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">O teste gratuito do plano <strong>Profissional</strong> de
      <strong>${store(p.storeName)}</strong> termina <strong>${when}</strong>.</p>
    <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Para continuar com catálogo ilimitado, recebimento por gateway e domínio próprio,
      assine agora. Se preferir, não faça nada: a loja segue no plano Grátis, sem cobrança e sem perder dados.</p>
    ${billingButton(p.billingUrl, 'Assinar o Profissional')}`);
}

export function welcomeTemplate(p: SetupBase): MailTemplate {
  return template(`Bem-vinda à sua nova loja, ${p.storeName}! 🌸`, `
    ${heading(p.name)}
    <p style="color:#5a4a42;font-size:15px;margin:0 0 20px"><strong>${store(p.storeName)}</strong> já está no ar!
      Agora é deixar a loja com a sua cara: escolha um visual, conte pra gente o que você vende e cadastre seus primeiros produtos.</p>
    <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Preparamos um passo a passo rápido no seu painel — leva poucos minutos.</p>
    ${billingButton(p.setupUrl, 'Configurar minha loja')}`);
}

/**
 * Recuperação de pedido não pago. `couponCode` é opcional de propósito: o
 * primeiro lembrete costuma bastar, e queimar desconto em quem ia pagar de
 * qualquer jeito é margem jogada fora. Quando a loja opta por incentivar, o
 * cupom entra aqui — pessoal e de uso único (ver `CouponAutomationService`).
 */
export function cartRecoveryTemplate(p: {
  name: string;
  storeName: string;
  orderUrl: string;
  couponCode?: string;
  couponLabel?: string;
}): MailTemplate {
  const incentive = p.couponCode
    ? `<p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Para facilitar, separamos o cupom
        <strong>${escapeHtml(p.couponCode)}</strong>${p.couponLabel ? ` (${escapeHtml(p.couponLabel)})` : ''} só para você.</p>`
    : '';
  return template(`Seu pedido em ${p.storeName} está te esperando 🌸`, `
    ${heading(p.name)}
    <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">Vimos que você começou um pedido em
      <strong>${store(p.storeName)}</strong> mas o pagamento ainda não foi concluído. As flores certas fazem toda a diferença — que tal finalizar agora?</p>
    ${incentive}
    ${billingButton(p.orderUrl, 'Concluir meu pedido')}`);
}

export function onboardingNudgeTemplate(p: SetupBase): MailTemplate {
  return template(`Falta pouco para ${p.storeName} vender online`, `
    ${heading(p.name)}
    <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">Notamos que <strong>${store(p.storeName)}</strong> ainda não concluiu a
      configuração inicial. Em poucos minutos você define o visual e cadastra seus produtos — e a loja fica pronta para receber pedidos.</p>
    ${billingButton(p.setupUrl, 'Concluir a configuração')}`);
}
