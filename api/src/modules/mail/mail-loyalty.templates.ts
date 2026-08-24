import type { LocaleContext } from 'src/common/i18n/locale-context';
import { formatMoney } from 'src/common/i18n/locale-context';
import { billingButton, billingShell, escapeHtml } from './mail-template.utils';

export interface MailTemplate {
  subject: string;
  html: string;
}

/**
 * Tom da comunicação de fidelidade, espelhando `BRAND_TONES` do frontend
 * (`types/brand-tone.ts`).
 *
 * Não é enfeite. Uma floricultura que vende coroas fúnebres não pode mandar
 * "Parabéns! 🎉 Você subiu de nível" para quem acabou de enterrar alguém — e é
 * exatamente esse cliente que compra de novo, todo ano, na mesma data. O tom
 * `sobrio` remove emoji, exclamação e vocabulário de celebração; a mensagem
 * continua existindo, mas em voz baixa.
 *
 * O tom vive no CATÁLOGO, como um `select` ICU, e não em mapas aqui no código.
 * A razão é que tom e idioma se cruzam: "Oba" não tem tradução única, e a
 * fronteira entre celebrar e não celebrar não cai no mesmo lugar em toda
 * língua. Quem traduz precisa poder mexer nos dois eixos de uma vez — se o
 * mapa ficasse aqui, só um desenvolvedor conseguiria.
 */
export const MAIL_TONES = [
  'romantico',
  'sobrio',
  'corporativo',
  'botanico',
  'festivo',
] as const;
export type MailTone = (typeof MAIL_TONES)[number];

/** `romantico` é o default histórico — muda o tom, nunca some a mensagem. */
const toneOf = (tone: MailTone | undefined): MailTone =>
  tone && MAIL_TONES.includes(tone) ? tone : 'romantico';

const heading = (text: string) =>
  `<h1 style="color:#7a2e3d;font-size:22px;margin:0 0 8px">${escapeHtml(text)}</h1>`;

const paragraph = (html: string) =>
  `<p style="color:#5a4a42;font-size:15px;margin:0 0 20px">${html}</p>`;

const template = (subject: string, inner: string): MailTemplate => ({
  subject,
  html: billingShell(inner),
});

export interface ReviewInviteData {
  name: string;
  storeName: string;
  reviewUrl: string;
  points: number;
  tone?: MailTone;
  /** Idioma de quem VAI LER — o comprador, não a loja. */
  locale?: string | null;
}

/*
 * Os quatro valores abaixo aparecem em quase toda mensagem deste arquivo, e
 * dois deles (`cheer`, `greeting`) só existem por causa do tom. Resolvê-los
 * uma vez por template evita repetir o `select` em cada chamada — e deixa
 * claro que `program` e `cheer` são TEXTO TRADUZIDO entrando noutra frase,
 * não literais de código.
 */
function voice(ctx: LocaleContext, tone: MailTone | undefined, name: string) {
  const selected = toneOf(tone);
  return {
    tone: selected,
    cheer: ctx.t('loyalty.cheer', { tone: selected }),
    greeting: ctx.t('loyalty.greeting', { tone: selected, name }),
    program: ctx.t('loyalty.program', { tone: selected }),
  };
}

/** Convite para avaliar, 7 dias após a entrega. */
export function reviewInviteTemplate(
  ctx: LocaleContext,
  p: ReviewInviteData,
): MailTemplate {
  const v = voice(ctx, p.tone, p.name);
  const reward =
    p.points > 0
      ? paragraph(
          ctx.t.html('loyalty.reviewInvite.reward', { points: p.points }),
        )
      : '';
  return template(
    ctx.t('loyalty.reviewInvite.subject', {
      tone: v.tone,
      cheer: v.cheer,
      store: p.storeName,
    }),
    `
    ${heading(v.greeting)}
    ${paragraph(ctx.t.html('loyalty.reviewInvite.intro'))}
    ${reward}
    ${billingButton(p.reviewUrl, ctx.t('loyalty.reviewInvite.cta'))}`,
  );
}

export interface CashbackExpiringData {
  name: string;
  storeName: string;
  amountCents: number;
  daysLeft: number;
  storeUrl: string;
  /** Ocasião próxima detectada no histórico (ex.: "aniversário da sua mãe"). */
  occasion?: string;
  tone?: MailTone;
  /** Idioma de quem VAI LER — o comprador, não a loja. */
  locale?: string | null;
}

/**
 * Cashback prestes a vencer. Quando há uma ocasião conhecida no histórico do
 * cliente, o e-mail a menciona — é a diferença entre "use seu saldo" e "o
 * aniversário da sua mãe é dia 12; seu saldo vence antes".
 */
export function cashbackExpiringTemplate(
  ctx: LocaleContext,
  p: CashbackExpiringData,
): MailTemplate {
  const v = voice(ctx, p.tone, p.name);
  const when = ctx.t('loyalty.cashbackExpiring.when', { daysLeft: p.daysLeft });
  // Moeda DA LOJA formatada para o idioma de quem lê — nada é convertido.
  const amount = formatMoney(p.amountCents, ctx);
  const occasionLine = p.occasion
    ? paragraph(
        ctx.t.html('loyalty.cashbackExpiring.occasion', {
          occasion: p.occasion,
        }),
      )
    : '';
  return template(
    ctx.t('loyalty.cashbackExpiring.subject', { amount, when }),
    `
    ${heading(v.greeting)}
    ${paragraph(
      ctx.t.html('loyalty.cashbackExpiring.intro', {
        amount,
        program: v.program,
        store: p.storeName,
        when,
      }),
    )}
    ${occasionLine}
    ${billingButton(p.storeUrl, ctx.t('loyalty.cashbackExpiring.cta'))}`,
  );
}

export interface TierReachedData {
  name: string;
  storeName: string;
  tierName: string;
  benefits: string;
  storeUrl: string;
  tone?: MailTone;
  /** Idioma de quem VAI LER — o comprador, não a loja. */
  locale?: string | null;
}

/** Nível alcançado. Sai uma vez por promoção — nunca a cada compra. */
export function tierReachedTemplate(
  ctx: LocaleContext,
  p: TierReachedData,
): MailTemplate {
  const v = voice(ctx, p.tone, p.name);
  return template(
    ctx.t('loyalty.tierReached.subject', {
      tone: v.tone,
      cheer: v.cheer,
      tier: p.tierName,
      store: p.storeName,
    }),
    `
    ${heading(v.greeting)}
    ${paragraph(
      ctx.t.html('loyalty.tierReached.intro', {
        store: p.storeName,
        tier: p.tierName,
      }),
    )}
    ${paragraph(ctx.t.html('loyalty.tierReached.benefits', { benefits: p.benefits }))}
    ${billingButton(p.storeUrl, ctx.t('loyalty.tierReached.cta'))}`,
  );
}

export interface OccasionReminderData {
  name: string;
  storeName: string;
  occasion: string;
  date: string;
  storeUrl: string;
  /** Cupom gerado para a ocasião, quando houver. */
  couponCode?: string;
  tone?: MailTone;
  /** Idioma de quem VAI LER — o comprador, não a loja. */
  locale?: string | null;
}

/**
 * Lembrete de ocasião, 7 dias antes. É o e-mail mais valioso do conjunto numa
 * floricultura: a compra é sazonal e o cliente esquece a data, não a loja.
 */
export function occasionReminderTemplate(
  ctx: LocaleContext,
  p: OccasionReminderData,
): MailTemplate {
  const v = voice(ctx, p.tone, p.name);
  const coupon = p.couponCode
    ? paragraph(
        ctx.t.html('loyalty.occasionReminder.coupon', { code: p.couponCode }),
      )
    : '';
  return template(
    ctx.t('loyalty.occasionReminder.subject', {
      occasion: p.occasion,
      date: p.date,
    }),
    `
    ${heading(v.greeting)}
    ${paragraph(
      ctx.t.html('loyalty.occasionReminder.intro', {
        store: p.storeName,
        occasion: p.occasion,
        date: p.date,
      }),
    )}
    ${coupon}
    ${billingButton(p.storeUrl, ctx.t('loyalty.occasionReminder.cta'))}`,
  );
}

export interface WinBackData {
  name: string;
  storeName: string;
  couponCode: string;
  discountLabel: string;
  storeUrl: string;
  tone?: MailTone;
  /** Idioma de quem VAI LER — o comprador, não a loja. */
  locale?: string | null;
}

/** Reativação de quem não compra há muito tempo. */
export function winBackTemplate(
  ctx: LocaleContext,
  p: WinBackData,
): MailTemplate {
  const v = voice(ctx, p.tone, p.name);
  return template(
    ctx.t('loyalty.winBack.subject', { tone: v.tone, store: p.storeName }),
    `
    ${heading(v.greeting)}
    ${paragraph(
      ctx.t.html('loyalty.winBack.intro', {
        code: p.couponCode,
        discount: p.discountLabel,
        store: p.storeName,
      }),
    )}
    ${billingButton(p.storeUrl, ctx.t('loyalty.winBack.cta'))}`,
  );
}
