import { escapeHtml, escapeHtmlAttribute, formatBRL, orderUrl, safeHttpUrl } from './mail-template.utils';
import type { MailTemplate } from './mail-billing.templates';

export function otpTemplate(storeName: string, name: string, code: string): MailTemplate {
  return { subject: `🌸 Código de verificação — ${storeName}`, html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">Olá, ${escapeHtml(name)} 👋</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">Use o código abaixo para concluir o seu acesso ao painel administrativo:</p>
      <div style="text-align:center;background:#fff;border:2px solid #c9974d;border-radius:8px;padding:20px;margin:0 0 24px">
        <span style="font-size:36px;font-weight:bold;letter-spacing:10px;color:#7a2e3d">${escapeHtml(code)}</span>
      </div>
      <p style="color:#7a6a5f;font-size:13px;margin:0">O código expira em <strong>10 minutos</strong>. Se você não solicitou este acesso, ignore este email.</p>
    </div>`,
  };
}

export interface OrderConfirmationData {
  customerName: string; orderId: string; total: number;
  items: { name: string; quantity: number; unitPrice: number }[];
  accessToken: string; frontendUrl: string;
  /** Assunto e abertura do template versionado da loja (incremento 023). */
  subject?: string; intro?: string;
}

export function orderConfirmationTemplate(storeName: string, data: OrderConfirmationData): MailTemplate {
  const rows = data.items.map((item) => `<tr>
    <td style="padding:8px 0;color:#3d2b1f;font-size:14px">${escapeHtml(item.name)}</td>
    <td style="padding:8px 0;color:#7a6a5f;font-size:14px;text-align:center">${item.quantity}</td>
    <td style="padding:8px 0;color:#3d2b1f;font-size:14px;text-align:right">${formatBRL(item.unitPrice * item.quantity)}</td>
  </tr>`).join('');
  const href = escapeHtmlAttribute(orderUrl(data.frontendUrl, data.orderId, data.accessToken));
  const intro = data.intro
    ? escapeHtml(data.intro)
    : `Olá, ${escapeHtml(data.customerName)}. Recebemos seu pedido e em breve entraremos em contato.`;
  return { subject: data.subject ?? `✅ Pedido recebido — ${storeName}`, html: `
    <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 4px">Pedido recebido! 🌸</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">${intro}</p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px"><thead><tr style="border-bottom:1px solid #ecddcf">
        <th style="text-align:left;padding:8px 0">Produto</th><th style="text-align:center;padding:8px 0">Qtd</th><th style="text-align:right;padding:8px 0">Valor</th>
      </tr></thead><tbody>${rows}</tbody><tfoot><tr style="border-top:1px solid #ecddcf">
        <td colspan="2" style="padding:12px 0;font-weight:bold">Total</td><td style="padding:12px 0;font-weight:bold;text-align:right">${formatBRL(data.total)}</td>
      </tr></tfoot></table><a href="${href}" style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px">Ver pedido</a>
      <p style="color:#7a6a5f;font-size:12px;margin:24px 0 0">Pagamento via Pix — o código está disponível na página do pedido.</p>
    </div>`,
  };
}

export interface OrderStatusData {
  customerName: string; orderId: string; status: string; statusLabel: string; accessToken: string; frontendUrl: string;
  /** Assunto e abertura do template versionado da loja (incremento 023). */
  subject?: string; intro?: string;
}
const STATUS_EMOJI: Record<string, string> = {
  confirmado: '✅', em_preparo: '🌸', em_entrega: '🚚', entregue: '🎉', cancelado: '❌',
};

export function orderStatusTemplate(storeName: string, data: OrderStatusData): MailTemplate {
  const emoji = STATUS_EMOJI[data.status] ?? '📦';
  const label = escapeHtml(data.statusLabel);
  const href = escapeHtmlAttribute(orderUrl(data.frontendUrl, data.orderId, data.accessToken));
  const intro = data.intro
    ? escapeHtml(data.intro)
    : `Olá, ${escapeHtml(data.customerName)}! O status do seu pedido foi atualizado para <strong>${label}</strong>.`;
  return { subject: data.subject ?? `${emoji} Pedido ${data.statusLabel} — ${storeName}`, html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${emoji} ${label}</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">${intro}</p>
      <a href="${href}" style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px">Ver pedido</a>
    </div>`,
  };
}

export function stockAlertTemplate(storeName: string, lots: { productName: string; quantity: number; expiresAt: Date }[]): MailTemplate {
  const rows = lots.map((lot) => `<tr><td>${escapeHtml(lot.productName)}</td><td style="text-align:center">${lot.quantity} un.</td>
    <td style="text-align:right">${lot.expiresAt.toLocaleDateString('pt-BR')}</td></tr>`).join('');
  return { subject: `⚠️ Lotes próximos do vencimento — ${storeName}`, html: `
    <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1>⚠️ Alerta de estoque</h1><p>Os seguintes lotes vencem nos próximos 3 dias:</p>
      <table style="width:100%;border-collapse:collapse"><thead><tr><th>Produto</th><th>Qtd</th><th>Vence em</th></tr></thead><tbody>${rows}</tbody></table>
      <p style="font-size:12px">Acesse o painel para ajustar o estoque.</p>
    </div>`,
  };
}

const CUSTOM_ORDER_OCCASION_LABELS: Record<string, string> = {
  aniversario: 'Aniversário', romance: 'Romance', luto: 'Luto',
  agradecimento: 'Agradecimento', nascimento: 'Nascimento', casamento: 'Casamento', outro: 'Outro',
};
const CUSTOM_ORDER_CONTAINER_LABELS: Record<string, string> = {
  cesta_vime: 'Cesta de vime', caixa: 'Caixa', vaso: 'Vaso',
  buque_papel: 'Buquê em papel', outro: 'Outro',
};
const CUSTOM_ORDER_SIZE_LABELS: Record<string, string> = {
  pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande',
};
const CUSTOM_ORDER_BUDGET_LABELS: Record<string, string> = {
  ate_100: 'Até R$ 100', '100_200': 'R$ 100 a R$ 200', '200_350': 'R$ 200 a R$ 350',
  acima_350: 'Acima de R$ 350', sem_preferencia: 'Sem preferência',
};

export interface CustomOrderRequestData {
  customerName: string; customerPhone: string;
  occasion: string | null; containerType: string; size: string;
  budgetRange: string | null; desiredDate: Date | null; notes: string;
}

export function customOrderRequestTemplate(storeName: string, data: CustomOrderRequestData): MailTemplate {
  const rows: [string, string][] = [
    ['Ocasião', data.occasion ? (CUSTOM_ORDER_OCCASION_LABELS[data.occasion] ?? data.occasion) : 'Não informada'],
    ['Recipiente', CUSTOM_ORDER_CONTAINER_LABELS[data.containerType] ?? data.containerType],
    ['Tamanho', CUSTOM_ORDER_SIZE_LABELS[data.size] ?? data.size],
    ['Orçamento', data.budgetRange ? (CUSTOM_ORDER_BUDGET_LABELS[data.budgetRange] ?? data.budgetRange) : 'Não informado'],
    ['Data desejada', data.desiredDate ? data.desiredDate.toLocaleDateString('pt-BR') : 'Não informada'],
  ];
  const tableRows = rows.map(([label, value]) => `<tr>
    <td style="padding:6px 0;color:#7a6a5f;font-size:13px">${escapeHtml(label)}</td>
    <td style="padding:6px 0;color:#3d2b1f;font-size:13px;text-align:right">${escapeHtml(value)}</td>
  </tr>`).join('');
  return { subject: `🧺 Novo pedido personalizado — ${storeName}`, html: `
    <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">🧺 Novo pedido personalizado</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 16px"><strong>${escapeHtml(data.customerName)}</strong> · ${escapeHtml(data.customerPhone)}</p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px">${tableRows}</table>
      ${data.notes ? `<p style="color:#5a4a42;font-size:13px;margin:0 0 16px"><strong>Observações:</strong> ${escapeHtml(data.notes)}</p>` : ''}
      <p style="color:#7a6a5f;font-size:12px;margin:0">Acesse "Pedidos personalizados" no painel para orçar e responder ao cliente.</p>
    </div>`,
  };
}

export function passwordResetTemplate(storeName: string, name: string, link: string): MailTemplate {
  const safeStore = escapeHtml(storeName);
  return { subject: `🔑 Redefinição de senha — ${storeName}`, html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px">Olá, ${escapeHtml(name)} 👋</h1>
      <p>Recebemos um pedido para redefinir a senha do painel de <strong>${safeStore}</strong>. Clique no botão abaixo para escolher uma nova senha:</p>
      <div style="text-align:center"><a href="${escapeHtmlAttribute(safeHttpUrl(link))}">Redefinir minha senha</a></div>
      <p>O link expira em <strong>30 minutos</strong> e só pode ser usado uma vez. Se você não solicitou, ignore este email — sua senha continua a mesma.</p>
    </div>`,
  };
}
