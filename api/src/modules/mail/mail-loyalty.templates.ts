import {
  billingButton,
  billingShell,
  escapeHtml,
  formatBRL,
} from './mail-template.utils';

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
 */
export const MAIL_TONES = ['romantico', 'sobrio', 'corporativo', 'botanico', 'festivo'] as const;
export type MailTone = (typeof MAIL_TONES)[number];

interface ToneVoice {
  /** Prefixo de assunto celebratório — vazio nos tons que não celebram. */
  cheer: string;
  greeting: (name: string) => string;
  /** Como o programa se chama na frase. */
  program: string;
}

const VOICES: Record<MailTone, ToneVoice> = {
  romantico: {
    cheer: '🌸 ',
    greeting: (name) => `Que bom ter você por aqui, ${name}`,
    program: 'seu jardim',
  },
  sobrio: {
    cheer: '',
    greeting: (name) => `Olá, ${name}`,
    program: 'seu programa de benefícios',
  },
  corporativo: {
    cheer: '',
    greeting: (name) => `Olá, ${name}`,
    program: 'seu programa de vantagens',
  },
  botanico: {
    cheer: '🌿 ',
    greeting: (name) => `Olá, ${name}`,
    program: 'seu jardim',
  },
  festivo: {
    cheer: '🎉 ',
    greeting: (name) => `Oba, ${name}`,
    program: 'seu clube',
  },
};

function voiceOf(tone: MailTone | undefined): ToneVoice {
  return VOICES[tone ?? 'romantico'] ?? VOICES.romantico;
}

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
}

/** Convite para avaliar, 7 dias após a entrega. */
export function reviewInviteTemplate(p: ReviewInviteData): MailTemplate {
  const voice = voiceOf(p.tone);
  const subject =
    p.tone === 'sobrio'
      ? `Como foi sua experiência com ${p.storeName}?`
      : `${voice.cheer}Como ficaram suas flores?`;
  const reward =
    p.points > 0
      ? paragraph(
          `Sua avaliação vale até <strong>${p.points} pontos</strong>, que viram desconto na próxima compra.`,
        )
      : '';
  return template(
    subject,
    `
    ${heading(voice.greeting(p.name))}
    ${paragraph(
      `Faz uma semana que seu pedido foi entregue. Contar como foi ajuda quem está escolhendo agora — e leva dois minutos.`,
    )}
    ${reward}
    ${billingButton(p.reviewUrl, 'Avaliar meu pedido')}`,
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
}

/**
 * Cashback prestes a vencer. Quando há uma ocasião conhecida no histórico do
 * cliente, o e-mail a menciona — é a diferença entre "use seu saldo" e "o
 * aniversário da sua mãe é dia 12; seu saldo vence antes".
 */
export function cashbackExpiringTemplate(p: CashbackExpiringData): MailTemplate {
  const voice = voiceOf(p.tone);
  const when = p.daysLeft <= 1 ? 'amanhã' : `em ${p.daysLeft} dias`;
  const occasionLine = p.occasion
    ? paragraph(
        `Pelo seu histórico, ${escapeHtml(p.occasion)} está chegando. Pode ser uma boa hora para usar.`,
      )
    : '';
  return template(
    `Seu saldo de ${formatBRL(p.amountCents)} vence ${when}`,
    `
    ${heading(voice.greeting(p.name))}
    ${paragraph(
      `Você tem <strong>${formatBRL(p.amountCents)}</strong> em ${voice.program} na ${escapeHtml(
        p.storeName,
      )}, e esse saldo vence <strong>${when}</strong>.`,
    )}
    ${occasionLine}
    ${billingButton(p.storeUrl, 'Usar meu saldo')}`,
  );
}

export interface TierReachedData {
  name: string;
  storeName: string;
  tierName: string;
  benefits: string;
  storeUrl: string;
  tone?: MailTone;
}

/** Nível alcançado. Sai uma vez por promoção — nunca a cada compra. */
export function tierReachedTemplate(p: TierReachedData): MailTemplate {
  const voice = voiceOf(p.tone);
  const subject =
    p.tone === 'sobrio'
      ? `Você agora é ${p.tierName} na ${p.storeName}`
      : `${voice.cheer}Você chegou a ${p.tierName}`;
  return template(
    subject,
    `
    ${heading(voice.greeting(p.name))}
    ${paragraph(
      `Suas compras na ${escapeHtml(p.storeName)} levaram você ao nível <strong>${escapeHtml(
        p.tierName,
      )}</strong>.`,
    )}
    ${paragraph(`A partir de agora: ${escapeHtml(p.benefits)}.`)}
    ${billingButton(p.storeUrl, 'Ver minha conta')}`,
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
}

/**
 * Lembrete de ocasião, 7 dias antes. É o e-mail mais valioso do conjunto numa
 * floricultura: a compra é sazonal e o cliente esquece a data, não a loja.
 */
export function occasionReminderTemplate(p: OccasionReminderData): MailTemplate {
  const voice = voiceOf(p.tone);
  const coupon = p.couponCode
    ? paragraph(
        `Separamos o cupom <strong>${escapeHtml(p.couponCode)}</strong> para essa data.`,
      )
    : '';
  return template(
    `${escapeHtml(p.occasion)} está chegando (${escapeHtml(p.date)})`,
    `
    ${heading(voice.greeting(p.name))}
    ${paragraph(
      `Uma data que você cadastrou na ${escapeHtml(p.storeName)} se aproxima: <strong>${escapeHtml(
        p.occasion,
      )}</strong>, em <strong>${escapeHtml(p.date)}</strong>.`,
    )}
    ${coupon}
    ${billingButton(p.storeUrl, 'Escolher as flores')}`,
  );
}

export interface WinBackData {
  name: string;
  storeName: string;
  couponCode: string;
  discountLabel: string;
  storeUrl: string;
  tone?: MailTone;
}

/** Reativação de quem não compra há muito tempo. */
export function winBackTemplate(p: WinBackData): MailTemplate {
  const voice = voiceOf(p.tone);
  return template(
    p.tone === 'sobrio'
      ? `Um benefício para sua próxima compra na ${p.storeName}`
      : `Faz tempo que não nos vemos`,
    `
    ${heading(voice.greeting(p.name))}
    ${paragraph(
      `Preparamos o cupom <strong>${escapeHtml(p.couponCode)}</strong> (${escapeHtml(
        p.discountLabel,
      )}) para sua próxima compra na ${escapeHtml(p.storeName)}.`,
    )}
    ${billingButton(p.storeUrl, 'Ver a loja')}`,
  );
}
