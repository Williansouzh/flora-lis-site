import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { currentTenant } from 'src/common/tenant-context';
import { MailQueue, type MailMessage } from './mail.queue';

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from: string;
  private readonly enabled: boolean;

  constructor(
    private readonly config: ConfigService,
    private readonly queue: MailQueue,
  ) {
    const host = this.config.get<string>('smtpHost');
    this.from = this.config.get<string>('smtpFrom') ?? 'Flora & Lis <noreply@floraelis.com.br>';
    this.enabled = !!host;

    if (this.enabled) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.config.get<number>('smtpPort') ?? 587,
        secure: this.config.get<boolean>('smtpSecure') ?? false,
        auth: {
          user: this.config.get<string>('smtpUser'),
          pass: this.config.get<string>('smtpPass'),
        },
      });
      this.logger.log(`Email habilitado via ${host}`);
    } else {
      this.logger.warn('SMTP_HOST não configurado — emails desabilitados.');
    }
  }

  /** True quando o SMTP está configurado e os emails serão realmente enviados. */
  get isEnabled(): boolean {
    return this.enabled;
  }

  onModuleInit(): void {
    // O worker entrega com throwOnFailure=true para que uma falha rejeite o job
    // e o BullMQ reprograme o retry (o backoff é da própria fila).
    if (this.queue.isEnabled) {
      this.queue.process((message) => this.deliver(message, true));
      this.logger.log('Envio de e-mail em segundo plano (fila) ativo.');
    }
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
    const safeName = escapeHtml(name);
    await this.send(to, `🌸 Código de verificação — ${this.storeName}`, `
      <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${safeName} 👋</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Use o código abaixo para concluir o seu acesso ao painel administrativo:
        </p>
        <div style="text-align:center;background:#fff;border:2px solid #c9974d;border-radius:8px;padding:20px;margin:0 0 24px">
          <span style="font-size:36px;font-weight:bold;letter-spacing:10px;color:#7a2e3d">${code}</span>
        </div>
        <p style="color:#7a6a5f;font-size:13px;margin:0">
          O código expira em <strong>10 minutos</strong>. Se você não solicitou este acesso, ignore este email.
        </p>
      </div>
    `);
  }

  async sendOrderConfirmation(to: string, orderData: {
    customerName: string;
    orderId: string;
    total: number;
    items: { name: string; quantity: number; unitPrice: number }[];
    accessToken: string;
    frontendUrl: string;
  }, throwOnFailure = false): Promise<void> {
    const { customerName, orderId, total, items, accessToken, frontendUrl } = orderData;
    const itemsHtml = items.map(i =>
      `<tr>
        <td style="padding:8px 0;color:#3d2b1f;font-size:14px">${escapeHtml(i.name)}</td>
        <td style="padding:8px 0;color:#7a6a5f;font-size:14px;text-align:center">${i.quantity}</td>
        <td style="padding:8px 0;color:#3d2b1f;font-size:14px;text-align:right">${formatBRL(i.unitPrice * i.quantity)}</td>
      </tr>`
    ).join('');

    await this.send(to, `✅ Pedido recebido — ${this.storeName}`, `
      <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 4px">Pedido recebido! 🌸</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Olá, ${escapeHtml(customerName)}. Recebemos seu pedido e em breve entraremos em contato.</p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 16px">
          <thead>
            <tr style="border-bottom:1px solid #ecddcf">
              <th style="text-align:left;padding:8px 0;color:#7a6a5f;font-size:12px;font-weight:normal">Produto</th>
              <th style="text-align:center;padding:8px 0;color:#7a6a5f;font-size:12px;font-weight:normal">Qtd</th>
              <th style="text-align:right;padding:8px 0;color:#7a6a5f;font-size:12px;font-weight:normal">Valor</th>
            </tr>
          </thead>
          <tbody>${itemsHtml}</tbody>
          <tfoot>
            <tr style="border-top:1px solid #ecddcf">
              <td colspan="2" style="padding:12px 0;font-weight:bold;color:#3d2b1f">Total</td>
              <td style="padding:12px 0;font-weight:bold;color:#7a2e3d;text-align:right;font-size:16px">${formatBRL(total)}</td>
            </tr>
          </tfoot>
        </table>
        <a href="${escapeHtmlAttribute(orderUrl(frontendUrl, orderId, accessToken))}"
           style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-size:14px">
          Ver pedido
        </a>
        <p style="color:#7a6a5f;font-size:12px;margin:24px 0 0">Pagamento via Pix — o código está disponível na página do pedido.</p>
      </div>
    `, throwOnFailure);
  }

  async sendOrderStatusChanged(to: string, orderData: {
    customerName: string;
    orderId: string;
    status: string;
    statusLabel: string;
    accessToken: string;
    frontendUrl: string;
  }, throwOnFailure = false): Promise<void> {
    const { customerName, orderId, status, statusLabel, accessToken, frontendUrl } = orderData;
    const emoji: Record<string, string> = {
      confirmado: '✅', em_preparo: '🌸', em_entrega: '🚚', entregue: '🎉', cancelado: '❌',
    };
    await this.send(to, `${emoji[status] ?? '📦'} Pedido ${statusLabel} — ${this.storeName}`, `
      <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${emoji[status] ?? '📦'} ${escapeHtml(statusLabel)}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Olá, ${escapeHtml(customerName)}! O status do seu pedido foi atualizado para <strong>${escapeHtml(statusLabel)}</strong>.
        </p>
        <a href="${escapeHtmlAttribute(orderUrl(frontendUrl, orderId, accessToken))}"
           style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-size:14px">
          Ver pedido
        </a>
      </div>
    `, throwOnFailure);
  }

  async sendStockAlert(to: string, lots: { productName: string; quantity: number; expiresAt: Date }[]): Promise<void> {
    const rows = lots.map(l =>
      `<tr>
        <td style="padding:8px 0;color:#3d2b1f;font-size:14px">${escapeHtml(l.productName)}</td>
        <td style="padding:8px 0;color:#7a6a5f;font-size:14px;text-align:center">${l.quantity} un.</td>
        <td style="padding:8px 0;color:#b3261e;font-size:14px;text-align:right">${l.expiresAt.toLocaleDateString('pt-BR')}</td>
      </tr>`
    ).join('');

    await this.send(to, `⚠️ Lotes próximos do vencimento — ${this.storeName}`, `
      <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">⚠️ Alerta de estoque</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Os seguintes lotes vencem nos próximos 3 dias:</p>
        <table style="width:100%;border-collapse:collapse">
          <thead>
            <tr style="border-bottom:1px solid #ecddcf">
              <th style="text-align:left;padding:8px 0;color:#7a6a5f;font-size:12px;font-weight:normal">Produto</th>
              <th style="text-align:center;padding:8px 0;color:#7a6a5f;font-size:12px;font-weight:normal">Qtd</th>
              <th style="text-align:right;padding:8px 0;color:#7a6a5f;font-size:12px;font-weight:normal">Vence em</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="color:#7a6a5f;font-size:12px;margin:24px 0 0">Acesse o painel para ajustar o estoque.</p>
      </div>
    `);
  }

  async sendPasswordReset(to: string, name: string, link: string): Promise<void> {
    const storeName = escapeHtml(this.storeName);
    await this.send(to, `🔑 Redefinição de senha — ${storeName}`, `
      <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${escapeHtml(name)} 👋</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Recebemos um pedido para redefinir a senha do painel de <strong>${storeName}</strong>.
          Clique no botão abaixo para escolher uma nova senha:
        </p>
        <div style="text-align:center;margin:0 0 24px">
          <a href="${escapeHtmlAttribute(safeHttpUrl(link))}" style="display:inline-block;background:#7a2e3d;color:#fbf6f2;text-decoration:none;padding:14px 32px;border-radius:999px;font-size:15px">
            Redefinir minha senha
          </a>
        </div>
        <p style="color:#7a6a5f;font-size:13px;margin:0">
          O link expira em <strong>30 minutos</strong> e só pode ser usado uma vez.
          Se você não solicitou, ignore este email — sua senha continua a mesma.
        </p>
      </div>
    `);
  }

  // ── Cobrança da plataforma (régua de dunning e teste gratuito) ────────────
  // Estes e-mails falam da ASSINATURA DA LOJA com a plataforma, não de um
  // pedido — por isso citam a loja em terceira pessoa e sempre levam ao painel.

  /** Cobrança falhou: a loja está no período de graça e pode perder recursos. */
  async sendPaymentFailed(
    to: string,
    p: { name: string; storeName: string; daysLeft: number; billingUrl: string },
  ): Promise<void> {
    const prazo =
      p.daysLeft <= 1 ? 'ainda hoje' : `nos próximos ${p.daysLeft} dias`;
    await this.send(to, `⚠️ Não conseguimos renovar o plano de ${p.storeName}`, `
      ${billingShell(`
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${p.name}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">
          A cobrança do plano <strong>Profissional</strong> de
          <strong>${p.storeName}</strong> não foi aprovada. Pode ter sido um
          cartão vencido ou sem limite — acontece.
        </p>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Sua loja continua funcionando normalmente. Atualize o pagamento
          <strong>${prazo}</strong> para não perder o gateway de pagamento, o
          domínio próprio e o catálogo ilimitado.
        </p>
        ${billingButton(p.billingUrl, 'Atualizar pagamento')}
      `)}
    `);
  }

  /** Fim do período de graça: recursos do plano pago foram removidos. */
  async sendPlanDowngraded(
    to: string,
    p: { name: string; storeName: string; billingUrl: string },
  ): Promise<void> {
    await this.send(to, `O plano de ${p.storeName} voltou para o Grátis`, `
      ${billingShell(`
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${p.name}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">
          Como não conseguimos renovar a assinatura, <strong>${p.storeName}</strong>
          voltou ao plano <strong>Grátis</strong>.
        </p>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Sua loja, seus produtos e seus pedidos continuam no ar — nada foi
          apagado. O que saiu foram os recursos do Profissional. Reative quando
          quiser, em um clique.
        </p>
        ${billingButton(p.billingUrl, 'Reativar o Profissional')}
      `)}
    `);
  }

  /** Teste gratuito perto do fim. */
  async sendTrialEnding(
    to: string,
    p: { name: string; storeName: string; daysLeft: number; billingUrl: string },
  ): Promise<void> {
    const quando = p.daysLeft <= 1 ? 'amanhã' : `em ${p.daysLeft} dias`;
    await this.send(to, `Seu teste do Profissional termina ${quando}`, `
      ${billingShell(`
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${p.name}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">
          O teste gratuito do plano <strong>Profissional</strong> de
          <strong>${p.storeName}</strong> termina <strong>${quando}</strong>.
        </p>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Para continuar com catálogo ilimitado, recebimento por gateway e
          domínio próprio, assine agora. Se preferir, não faça nada: a loja
          segue no plano Grátis, sem cobrança e sem perder dados.
        </p>
        ${billingButton(p.billingUrl, 'Assinar o Profissional')}
      `)}
    `);
  }

  /** Boas-vindas logo após criar a loja. */
  async sendWelcome(
    to: string,
    p: { name: string; storeName: string; setupUrl: string },
  ): Promise<void> {
    await this.send(to, `Bem-vinda à sua nova loja, ${p.storeName}! 🌸`, `
      ${billingShell(`
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${p.name}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">
          <strong>${p.storeName}</strong> já está no ar! Agora é deixar a loja
          com a sua cara: escolha um visual, conte pra gente o que você vende e
          cadastre seus primeiros produtos.
        </p>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">
          Preparamos um passo a passo rápido no seu painel — leva poucos minutos.
        </p>
        ${billingButton(p.setupUrl, 'Configurar minha loja')}
      `)}
    `);
  }

  /** Lembrete de pagamento para um pedido não pago (carrinho abandonado). */
  async sendCartRecovery(
    to: string,
    p: { name: string; storeName: string; orderUrl: string },
  ): Promise<void> {
    await this.send(to, `Seu pedido em ${p.storeName} está te esperando 🌸`, `
      ${billingShell(`
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${p.name}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">
          Vimos que você começou um pedido em <strong>${p.storeName}</strong> mas
          o pagamento ainda não foi concluído. As flores certas fazem toda a
          diferença — que tal finalizar agora?
        </p>
        ${billingButton(p.orderUrl, 'Concluir meu pedido')}
      `)}
    `);
  }

  /** Lembrete para quem criou a loja mas não concluiu a configuração. */
  async sendOnboardingNudge(
    to: string,
    p: { name: string; storeName: string; setupUrl: string },
  ): Promise<void> {
    await this.send(to, `Falta pouco para ${p.storeName} vender online`, `
      ${billingShell(`
        <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${p.name}</h1>
        <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">
          Notamos que <strong>${p.storeName}</strong> ainda não concluiu a
          configuração inicial. Em poucos minutos você define o visual e cadastra
          seus produtos — e a loja fica pronta para receber pedidos.
        </p>
        ${billingButton(p.setupUrl, 'Concluir a configuração')}
      `)}
    `);
  }

  /**
   * Renderiza o remetente (com o contexto de tenant do chamador) e despacha.
   *
   * `throwOnFailure=true` (e-mails transacionais do outbox) exige entrega
   * SÍNCRONA: o chamador acopla o próprio retry ao resultado. Os demais (avisos
   * em massa dos crons) vão para a fila quando ela existe — assim um SMTP lento
   * não segura o loop do cron. Se o enfileiramento falhar, cai no envio inline.
   */
  private async send(
    to: string,
    subject: string,
    html: string,
    throwOnFailure = false,
  ): Promise<void> {
    if (!this.enabled || !this.transporter) return;
    const message: MailMessage = { from: this.buildFrom(), to, subject, html };

    if (!throwOnFailure && this.queue.isEnabled) {
      try {
        await this.queue.add(message);
        return;
      } catch (err) {
        this.logger.warn(
          `Fila de e-mail indisponível, enviando inline: ${
            err instanceof Error ? err.message : 'erro desconhecido'
          }`,
        );
      }
    }

    await this.deliver(message, throwOnFailure);
  }

  /** Entrega efetiva via SMTP. Usada inline e pelo worker da fila. */
  private async deliver(
    message: MailMessage,
    throwOnFailure = false,
  ): Promise<void> {
    if (!this.transporter) return;
    try {
      await this.transporter.sendMail(message);
    } catch (err) {
      this.logger.error(`Falha ao enviar email para ${message.to}`, err as Error);
      if (throwOnFailure) throw err;
    }
  }

  /**
   * Remetente com o NOME da loja e o endereço do SMTP da plataforma
   * ("Jardim Secreto <noreply@plataforma.com.br>"). O endereço não pode ser o
   * da loja: só temos autorização de envio (SPF/DKIM) para o domínio da
   * plataforma — remetente forjado cairia em spam.
   */
  private buildFrom(): string {
    const tenant = currentTenant();
    if (!tenant) return this.from;

    // Extrai o endereço de `SMTP_FROM` ("Nome <email>" ou só "email").
    const address = this.from.match(/<([^>]+)>/)?.[1] ?? this.from;
    const name = tenant.name.replace(/["<>\\]/g, '').trim();
    return name ? `"${name}" <${address}>` : this.from;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character] as string);
}

function escapeHtmlAttribute(value: string): string {
  return escapeHtml(value);
}

function safeHttpUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('URL de email deve usar HTTP(S).');
  }
  return url.toString();
}

function orderUrl(base: string, orderId: string, token: string): string {
  const url = new URL(`/checkout/sucesso/${encodeURIComponent(orderId)}`, safeHttpUrl(base));
  url.searchParams.set('token', token);
  return url.toString();
}

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Moldura comum dos e-mails de cobrança da plataforma. */
function billingShell(inner: string): string {
  return `<div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#f3ede4;border:1px solid #e0d6c7">${inner}</div>`;
}

function billingButton(url: string, label: string): string {
  return `<div style="text-align:center">
      <a href="${url}" style="display:inline-block;background:#5c1a2a;color:#f3ede4;text-decoration:none;padding:14px 32px;font-size:14px">${label}</a>
    </div>`;
}
