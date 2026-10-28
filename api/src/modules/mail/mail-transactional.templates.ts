import {
  formatDate,
  formatMoney,
  type LocaleContext,
} from 'src/common/i18n/locale-context';
import {
  escapeHtml,
  escapeHtmlAttribute,
  orderUrl,
  safeHttpUrl,
} from './mail-template.utils';
import type { MailTemplate } from './mail-billing.templates';

/*
 * Templates transacionais.
 *
 * Todos recebem um `LocaleContext` em vez do nome da loja: além do nome, ele
 * carrega o IDIOMA DE QUEM VAI LER e a moeda e o fuso DA LOJA — eixos
 * separados, e é por isso que um cliente que escolheu inglês recebe o e-mail
 * em inglês com os valores em reais.
 *
 * A marcação continua sendo montada aqui, em código: o corpo de um e-mail tem
 * HTML, escape e links assinados, e nada disso deve entrar num catálogo que o
 * superadmin edita. O catálogo guarda só as FRASES; `<b>` nelas é a única tag
 * admitida, e quem a converte é `t.html` — que escapa os valores interpolados
 * e deixa passar só a ênfase.
 */

export function otpTemplate(
  ctx: LocaleContext,
  name: string,
  code: string,
): MailTemplate {
  return {
    subject: ctx.t('otp.subject', { store: ctx.storeName }),
    html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${escapeHtml(ctx.t('otp.greeting', { name }))}</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">${escapeHtml(ctx.t('otp.intro'))}</p>
      <div style="text-align:center;background:#fff;border:2px solid #c9974d;border-radius:8px;padding:20px;margin:0 0 24px">
        <span style="font-size:36px;font-weight:bold;letter-spacing:10px;color:#7a2e3d">${escapeHtml(code)}</span>
      </div>
      <p style="color:#7a6a5f;font-size:13px;margin:0">${ctx.t.html('otp.expiry')}</p>
    </div>`,
  };
}

export interface OrderConfirmationData {
  customerName: string;
  orderId: string;
  total: number;
  items: { name: string; quantity: number; unitPrice: number }[];
  accessToken: string;
  frontendUrl: string;
  /** Assunto e abertura do template versionado da loja (incremento 023). */
  subject?: string;
  intro?: string;
}

export function orderConfirmationTemplate(
  ctx: LocaleContext,
  data: OrderConfirmationData,
): MailTemplate {
  const rows = data.items
    .map(
      (item) => `<tr>
    <td style="padding:8px 0;color:#3d2b1f;font-size:14px">${escapeHtml(item.name)}</td>
    <td style="padding:8px 0;color:#7a6a5f;font-size:14px;text-align:center">${item.quantity}</td>
    <td style="padding:8px 0;color:#3d2b1f;font-size:14px;text-align:right">${formatMoney(item.unitPrice * item.quantity, ctx)}</td>
  </tr>`,
    )
    .join('');
  const href = escapeHtmlAttribute(
    orderUrl(data.frontendUrl, data.orderId, data.accessToken),
  );
  const intro = escapeHtml(
    data.intro ?? ctx.t('orderConfirmation.intro', { name: data.customerName }),
  );

  return {
    subject:
      data.subject ??
      ctx.t('orderConfirmation.subject', { store: ctx.storeName }),
    html: `
    <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 4px">${escapeHtml(ctx.t('orderConfirmation.heading'))}</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">${intro}</p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px"><thead><tr style="border-bottom:1px solid #ecddcf">
        <th style="text-align:left;padding:8px 0">${escapeHtml(ctx.t('orderConfirmation.product'))}</th><th style="text-align:center;padding:8px 0">${escapeHtml(ctx.t('orderConfirmation.quantity'))}</th><th style="text-align:right;padding:8px 0">${escapeHtml(ctx.t('orderConfirmation.amount'))}</th>
      </tr></thead><tbody>${rows}</tbody><tfoot><tr style="border-top:1px solid #ecddcf">
        <td colspan="2" style="padding:12px 0;font-weight:bold">${escapeHtml(ctx.t('orderConfirmation.total'))}</td><td style="padding:12px 0;font-weight:bold;text-align:right">${formatMoney(data.total, ctx)}</td>
      </tr></tfoot></table><a href="${href}" style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px">${escapeHtml(ctx.t('orderConfirmation.viewOrder'))}</a>
      <p style="color:#7a6a5f;font-size:12px;margin:24px 0 0">${escapeHtml(ctx.t('orderConfirmation.pixNote'))}</p>
    </div>`,
  };
}

export interface OrderStatusData {
  customerName: string;
  orderId: string;
  status: string;
  statusLabel: string;
  accessToken: string;
  frontendUrl: string;
  /** Assunto e abertura do template versionado da loja (incremento 023). */
  subject?: string;
  intro?: string;
}

const STATUS_EMOJI: Record<string, string> = {
  confirmado: '✅',
  em_preparo: '🌸',
  em_entrega: '🚚',
  entregue: '🎉',
  cancelado: '❌',
};

export function orderStatusTemplate(
  ctx: LocaleContext,
  data: OrderStatusData,
): MailTemplate {
  const emoji = STATUS_EMOJI[data.status] ?? '📦';
  const href = escapeHtmlAttribute(
    orderUrl(data.frontendUrl, data.orderId, data.accessToken),
  );
  const intro = data.intro
    ? escapeHtml(data.intro)
    : ctx.t.html('orderStatus.intro', {
        name: data.customerName,
        status: data.statusLabel,
      });

  return {
    subject:
      data.subject ??
      ctx.t('orderStatus.subject', {
        emoji,
        status: data.statusLabel,
        store: ctx.storeName,
      }),
    html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${escapeHtml(ctx.t('orderStatus.heading', { emoji, status: data.statusLabel }))}</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 24px">${intro}</p>
      <a href="${href}" style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px">${escapeHtml(ctx.t('orderStatus.viewOrder'))}</a>
    </div>`,
  };
}

export interface BouquetPreviewData {
  customerName: string;
  orderId: string;
  /** URL absoluta: o cliente de e-mail não resolve caminho relativo. */
  photoUrl: string;
  storeNote: string;
  expiresAt: Date;
  onTimeout: 'ship' | 'hold';
  /** Página de acompanhamento com o token, já ancorada na aprovação. */
  approvalUrl: string;
}

export function bouquetPreviewTemplate(
  ctx: LocaleContext,
  data: BouquetPreviewData,
): MailTemplate {
  const href = escapeHtmlAttribute(safeHttpUrl(data.approvalUrl));
  const deadline = formatDate(data.expiresAt, ctx, {
    hour: '2-digit',
    minute: '2-digit',
  });
  const note = data.storeNote
    ? `<p style="color:#5a4a42;font-size:14px;font-style:italic;margin:0 0 20px;padding:12px 16px;background:#fff;border-left:3px solid #c9974d">“${escapeHtml(data.storeNote)}”</p>`
    : '';
  const photo = /^https?:\/\//.test(data.photoUrl)
    ? `<a href="${href}"><img src="${escapeHtmlAttribute(data.photoUrl)}" alt="${escapeHtmlAttribute(ctx.t('bouquetPreview.photoAlt'))}" width="416" style="display:block;width:100%;max-width:416px;height:auto;border-radius:8px;margin:0 0 20px" /></a>`
    : '';

  return {
    subject: ctx.t('bouquetPreview.subject', { store: ctx.storeName }),
    html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${escapeHtml(ctx.t('bouquetPreview.heading'))}</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 20px">${escapeHtml(ctx.t('bouquetPreview.intro', { name: data.customerName }))}</p>
      ${photo}${note}
      <a href="${href}" style="display:inline-block;background:#7a2e3d;color:#fff;padding:12px 24px;text-decoration:none">${escapeHtml(ctx.t('bouquetPreview.action'))}</a>
      <p style="color:#7a6a5f;font-size:13px;margin:20px 0 0">${ctx.t.html(
        data.onTimeout === 'ship'
          ? 'bouquetPreview.deadlineShip'
          : 'bouquetPreview.deadlineHold',
        { time: deadline },
      )}</p>
    </div>`,
  };
}

export function stockAlertTemplate(
  ctx: LocaleContext,
  lots: { productName: string; quantity: number; expiresAt: Date }[],
): MailTemplate {
  const rows = lots
    .map(
      (
        lot,
      ) => `<tr><td>${escapeHtml(lot.productName)}</td><td style="text-align:center">${escapeHtml(ctx.t('stockAlert.units', { count: lot.quantity }))}</td>
    <td style="text-align:right">${formatDate(lot.expiresAt, ctx)}</td></tr>`,
    )
    .join('');

  return {
    subject: ctx.t('stockAlert.subject', { store: ctx.storeName }),
    html: `
    <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1>${escapeHtml(ctx.t('stockAlert.heading'))}</h1><p>${escapeHtml(ctx.t('stockAlert.intro', { count: lots.length }))}</p>
      <table style="width:100%;border-collapse:collapse"><thead><tr><th>${escapeHtml(ctx.t('stockAlert.product'))}</th><th>${escapeHtml(ctx.t('stockAlert.quantity'))}</th><th>${escapeHtml(ctx.t('stockAlert.expiresAt'))}</th></tr></thead><tbody>${rows}</tbody></table>
      <p style="font-size:12px">${escapeHtml(ctx.t('stockAlert.footer'))}</p>
    </div>`,
  };
}

export interface CustomOrderRequestData {
  customerName: string;
  customerPhone: string;
  occasion: string | null;
  containerType: string;
  size: string;
  budgetRange: string | null;
  desiredDate: Date | null;
  notes: string;
}

export function customOrderRequestTemplate(
  ctx: LocaleContext,
  data: CustomOrderRequestData,
): MailTemplate {
  /*
   * Os rótulos das opções vinham de quatro mapas locais neste arquivo —
   * a QUARTA cópia dos mesmos valores no repositório. Agora saem do catálogo,
   * chaveados pelo identificador persistido.
   */
  const option = (group: string, value: string | null, fallback: string) =>
    value ? ctx.t(`customOrder.${group}.${value}`) : ctx.t(fallback);

  const rows: [string, string][] = [
    [
      ctx.t('customOrderRequest.occasion'),
      option(
        'occasion',
        data.occasion,
        'customOrderRequest.notInformedFeminine',
      ),
    ],
    [
      ctx.t('customOrderRequest.container'),
      option('container', data.containerType, 'customOrderRequest.notInformed'),
    ],
    [
      ctx.t('customOrderRequest.size'),
      option('size', data.size, 'customOrderRequest.notInformed'),
    ],
    [
      ctx.t('customOrderRequest.budget'),
      option('budget', data.budgetRange, 'customOrderRequest.notInformed'),
    ],
    [
      ctx.t('customOrderRequest.desiredDate'),
      data.desiredDate
        ? formatDate(data.desiredDate, ctx, undefined, 'UTC')
        : ctx.t('customOrderRequest.notInformedFeminine'),
    ],
  ];

  const tableRows = rows
    .map(
      ([label, value]) => `<tr>
    <td style="padding:6px 0;color:#7a6a5f;font-size:13px">${escapeHtml(label)}</td>
    <td style="padding:6px 0;color:#3d2b1f;font-size:13px;text-align:right">${escapeHtml(value)}</td>
  </tr>`,
    )
    .join('');

  return {
    subject: ctx.t('customOrderRequest.subject', { store: ctx.storeName }),
    html: `
    <div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${escapeHtml(ctx.t('customOrderRequest.heading'))}</h1>
      <p style="color:#5a4a42;font-size:15px;margin:0 0 16px"><strong>${escapeHtml(data.customerName)}</strong> · ${escapeHtml(data.customerPhone)}</p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 16px">${tableRows}</table>
      ${data.notes ? `<p style="color:#5a4a42;font-size:13px;margin:0 0 16px"><strong>${escapeHtml(ctx.t('customOrderRequest.notes'))}</strong> ${escapeHtml(data.notes)}</p>` : ''}
      <p style="color:#7a6a5f;font-size:12px;margin:0">${escapeHtml(ctx.t('customOrderRequest.footer'))}</p>
    </div>`,
  };
}

export function passwordResetTemplate(
  ctx: LocaleContext,
  name: string,
  link: string,
): MailTemplate {
  return {
    subject: ctx.t('passwordReset.subject', { store: ctx.storeName }),
    html: `
    <div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:32px;background:#fbf6f2;border:1px solid #ecddcf;border-radius:12px">
      <h1 style="color:#7a2e3d;font-size:22px">${escapeHtml(ctx.t('passwordReset.greeting', { name }))}</h1>
      <p>${ctx.t.html('passwordReset.intro', { store: ctx.storeName })}</p>
      <div style="text-align:center"><a href="${escapeHtmlAttribute(safeHttpUrl(link))}">${escapeHtml(ctx.t('passwordReset.action'))}</a></div>
      <p>${ctx.t.html('passwordReset.expiry')}</p>
    </div>`,
  };
}
