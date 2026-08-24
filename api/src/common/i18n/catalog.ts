/*
 * v10 de propósito, e não a 11: a 11 é ESM-only, e este projeto compila para
 * CommonJS — o `require()` do build do Nest falharia em runtime, e o Jest
 * sequer carrega o módulo. Ao subir a major, o `type: module` do pacote
 * precisa ser resolvido antes.
 */
import { IntlMessageFormat } from 'intl-messageformat';
import { DEFAULT_LOCALE, type Locale } from './locales';
import { escapeHtml } from 'src/modules/mail/mail-template.utils';
import ptBR from 'src/messages/pt-BR/mail.json';
import enUS from 'src/messages/en-US/mail.json';
import es419 from 'src/messages/es-419/mail.json';

/**
 * Catálogo ICU do BACKEND.
 *
 * Cobre só o que a API ENTREGA diretamente — e-mail e notificação. Erros de
 * API não passam por aqui: eles viajam como `code` + `params` e quem traduz é
 * o frontend, que já conhece o idioma de quem está lendo. Por isso este
 * catálogo é pequeno e não tem nada a ver com o de `messages/` na raiz.
 *
 * Também não há painel de edição para estas mensagens: o corpo de um e-mail
 * transacional é código (tem HTML, escape, links assinados), não texto de
 * tela.
 */
type Catalog = Record<string, string>;

const CATALOGS: Record<Locale, Catalog> = {
  'pt-BR': flatten(ptBR),
  'en-US': flatten(enUS),
  'es-419': flatten(es419),
};

function flatten(source: unknown, prefix = '', out: Catalog = {}): Catalog {
  if (typeof source === 'string') {
    out[prefix] = source;
    return out;
  }
  if (!source || typeof source !== 'object') return out;
  for (const [key, value] of Object.entries(source)) {
    flatten(value, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

/*
 * Compilar ICU é caro; formatar com o compilado é barato. Um e-mail de status
 * de pedido roda por pedido, e a fila do outbox os processa em lote — sem
 * cache, cada mensagem recompilaria o mesmo template.
 */
const compiled = new Map<string, IntlMessageFormat>();

/**
 * Traduções publicadas pelo painel do superadmin, por cima do arquivo.
 *
 * Sem isto, traduzir um e-mail exigiria deploy — e a decisão de produto é que
 * quem traduz é o superadmin, num painel, sem passar por desenvolvedor. O
 * arquivo continua sendo o baseline: é ele que garante que a mensagem existe
 * mesmo com o banco fora do ar.
 *
 * Módulo puro de propósito. Quem preenche é `CatalogOverridesService`, que tem
 * o Nest, o banco e o bus de invalidação; aqui só entra o resultado. É o que
 * mantém `translate()` chamável de um teste, de um script e de dentro de um
 * template sem arrastar um container de injeção junto.
 */
const overrides = new Map<Locale, Map<string, string>>();

export function setCatalogOverrides(
  next: Partial<Record<Locale, Record<string, string>>>,
): void {
  overrides.clear();
  compiled.clear();
  for (const [locale, entries] of Object.entries(next)) {
    if (!entries) continue;
    overrides.set(locale as Locale, new Map(Object.entries(entries)));
  }
}

/** Chave publicada ganha do arquivo; o arquivo ganha da chave crua. */
function messageFor(locale: Locale, key: string): string | undefined {
  return (
    overrides.get(locale)?.get(key) ??
    CATALOGS[locale]?.[key] ??
    overrides.get(DEFAULT_LOCALE)?.get(key) ??
    CATALOGS[DEFAULT_LOCALE]?.[key]
  );
}

/** Baseline em ARQUIVO de um idioma — o que o painel mostra como original. */
export function baselineCatalog(locale: Locale): Record<string, string> {
  return { ...CATALOGS[locale] };
}

export type MessageParams = Record<string, string | number | Date>;

/**
 * Traduz uma chave no idioma pedido.
 *
 * Cai no idioma padrão quando falta a tradução, e devolve a própria chave
 * quando ela não existe em lugar nenhum — NUNCA lança. Um e-mail com uma frase
 * em português no meio é ruim; um pedido que não confirma porque o template
 * quebrou é pior.
 */
export function translate(
  locale: Locale,
  key: string,
  params?: MessageParams,
): string {
  const message = messageFor(locale, key);
  if (message === undefined) return key;

  // O id inclui a mensagem: um override publicado troca o texto sob a MESMA
  // chave, e um cache só por chave devolveria a versão antiga até o restart.
  const id = `${locale}:${key}:${message}`;
  let format = compiled.get(id);
  if (!format) {
    try {
      format = new IntlMessageFormat(message, locale);
    } catch {
      // ICU quebrado no catálogo: devolve o texto cru em vez de derrubar o envio.
      return message;
    }
    compiled.set(id, format);
  }

  try {
    /*
     * O handler de `b` não é decoração: sem ele o formatjs LANÇA em qualquer
     * mensagem com ênfase, e o catch abaixo devolveria a frase crua, com os
     * `{placeholders}` literais no e-mail. Aqui a ênfase vira texto simples —
     * é o certo para assunto e para trechos sem HTML. Quem quer a ênfase de
     * verdade usa `translateHtml`.
     */
    const result = format.format({ b: plain, ...params });
    return Array.isArray(result) ? result.join('') : String(result);
  } catch {
    return message;
  }
}

const plain = (chunks: unknown[]): string => chunks.join('');

/**
 * Traduz uma mensagem que contém ênfase, devolvendo HTML seguro.
 *
 * Existe porque `<b>` numa mensagem ICU não é texto: o formatjs a trata como
 * RICH TEXT e exige um handler para a tag — sem ele, `format()` lança e a
 * mensagem sai crua, com os `{placeholders}` literais na tela. Foi exatamente
 * o que aconteceu no primeiro corte deste catálogo.
 *
 * Os VALORES interpolados são escapados aqui; a tag, não. É o que permite o
 * nome de uma loja chamada `<Flora>` aparecer como texto enquanto o `<b>` da
 * mensagem vira `<strong>` de verdade.
 */
export function translateHtml(
  locale: Locale,
  key: string,
  params?: MessageParams,
): string {
  const message = messageFor(locale, key);
  if (message === undefined) return escapeHtml(key);

  const safe: Record<string, unknown> = {
    b: (chunks: unknown[]) => `<strong>${chunks.join('')}</strong>`,
  };
  for (const [name, value] of Object.entries(params ?? {})) {
    safe[name] = typeof value === 'string' ? escapeHtml(value) : value;
  }

  const id = `html:${locale}:${key}:${message}`;
  let format = compiled.get(id);
  if (!format) {
    try {
      format = new IntlMessageFormat(message, locale);
    } catch {
      return escapeHtml(message);
    }
    compiled.set(id, format);
  }

  try {
    const result = format.format(safe);
    return Array.isArray(result) ? result.join('') : String(result);
  } catch {
    return escapeHtml(message);
  }
}

/** Tradutor preso a um idioma, para um template inteiro. */
export function catalogFor(locale: Locale) {
  const t = (key: string, params?: MessageParams): string =>
    translate(locale, key, params);
  /** Variante que preserva a ênfase `<b>` como HTML. */
  t.html = (key: string, params?: MessageParams): string =>
    translateHtml(locale, key, params);
  return t;
}

export type Translator = ReturnType<typeof catalogFor>;
