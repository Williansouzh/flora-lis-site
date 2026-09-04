import { currentTenant } from '../tenant-context';
import { DEFAULT_LOCALE, isSupportedLocale, type Locale } from './locales';
import { catalogFor, type Translator } from './catalog';

/**
 * Tudo que uma mensagem SAINDO da API precisa para escrever no idioma certo e
 * formatar na moeda e no fuso certos — e-mail hoje, notificação de canal
 * amanhã. Não tem nada de específico de e-mail: quem escreve para alguém
 * precisa exatamente destes quatro eixos mais o tradutor.
 *
 * Repare que `locale` e `currency` vêm de fontes DIFERENTES: o idioma é de
 * quem lê, a moeda é da loja. Um cliente que escolheu inglês recebe o e-mail
 * em inglês com o valor em reais — nenhuma conversão acontece.
 */
export interface LocaleContext {
  locale: Locale;
  currency: string;
  timeZone: string;
  storeName: string;
  t: Translator;
}

/**
 * Idioma de quem vai LER — nunca o do request que disparou o envio.
 *
 * Um e-mail é lido pelo destinatário, e o request que o originou pode ter sido
 * de outra pessoa ou de ninguém: o outbox despacha mudança de status horas
 * depois, o dunning roda por cron sem request algum, e o aviso de carrinho
 * abandonado escreve justamente para quem NÃO voltou ao site.
 *
 * `Accept-Language` não entra nesta cadeia de propósito: é um palpite do
 * navegador sobre a sessão atual, não uma preferência durável de quem vai
 * abrir o e-mail amanhã no celular.
 */
export function localeForRecipient(
  recipient: { locale?: string | null } | null | undefined,
  tenantDefault?: string | null,
): Locale {
  if (isSupportedLocale(recipient?.locale)) return recipient.locale;
  if (isSupportedLocale(tenantDefault)) return tenantDefault;
  return DEFAULT_LOCALE;
}

/**
 * Monta o contexto de quem vai LER, a partir do tenant no contexto atual.
 *
 * Os fallbacks são os valores que estavam cravados no código antes da
 * separação de eixos — fora de um contexto de loja (script, teste), nada muda
 * de comportamento.
 */
export function readerContext(locale?: Locale | null): LocaleContext {
  const tenant = currentTenant();
  const resolved = localeForRecipient({ locale }, tenant?.defaultLocale);

  return {
    locale: resolved,
    currency: tenant?.currency ?? 'BRL',
    timeZone: tenant?.timeZone ?? 'America/Sao_Paulo',
    storeName: tenant?.name ?? 'Sua floricultura',
    t: catalogFor(resolved),
  };
}

/** Valor em centavos na moeda DA LOJA, formatado para o leitor. */
export function formatMoney(cents: number, ctx: LocaleContext): string {
  return new Intl.NumberFormat(ctx.locale, {
    style: 'currency',
    currency: ctx.currency,
  }).format(cents / 100);
}

/** Data no fuso DA LOJA, formatada para o leitor. */
export function formatDate(
  value: Date | string,
  ctx: LocaleContext,
  options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  },
  timeZone = ctx.timeZone,
): string {
  return new Intl.DateTimeFormat(ctx.locale, {
    ...options,
    timeZone,
  }).format(typeof value === 'string' ? new Date(value) : value);
}
