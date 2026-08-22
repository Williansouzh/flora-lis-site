/**
 * Locales suportados e negociação de tag BCP-47.
 *
 * Este arquivo é a FONTE da lista no backend; o frontend recebe a mesma união
 * por `types/generated/api-v1.d.ts` (o enum é declarado no OpenAPI). Não
 * duplicar a lista à mão do outro lado — divergência aqui vira bug silencioso
 * de negociação.
 *
 * IDIOMA e REGIÃO são eixos SEPARADOS. Nada neste arquivo decide moeda ou
 * fuso: isso vem de `tenant.region`/`tenant.currency`/`tenant.timeZone`. Um
 * comprador lendo em en-US numa loja brasileira continua pagando em BRL.
 */

export const SUPPORTED_LOCALES = ['pt-BR', 'en-US', 'es-419'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** Usado quando não há tenant no contexto (signup, health, erro de resolução). */
export const DEFAULT_LOCALE: Locale = 'pt-BR';

/**
 * Tag recebido → locale que o atende.
 *
 * `es-419` é o espanhol latino-americano (código CLDR) e cobre o mercado
 * adjacente inteiro com um catálogo só. `es-ES` cai nele conscientemente: o
 * peninsular recebendo o latino é um desalinhamento leve, e muito melhor do
 * que cair em português. Revisar se a Espanha virar mercado de verdade.
 */
export const LOCALE_ALIASES: Readonly<Record<string, Locale>> = {
  pt: 'pt-BR',
  'pt-PT': 'pt-BR',
  'pt-AO': 'pt-BR',
  en: 'en-US',
  'en-GB': 'en-US',
  'en-AU': 'en-US',
  'en-CA': 'en-US',
  es: 'es-419',
  'es-AR': 'es-419',
  'es-CL': 'es-419',
  'es-CO': 'es-419',
  'es-MX': 'es-419',
  'es-PE': 'es-419',
  'es-PY': 'es-419',
  'es-UY': 'es-419',
  'es-ES': 'es-419',
};

export function isSupportedLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

/**
 * Resolve UM candidato contra os locales permitidos. Devolve `null` quando não
 * há correspondência — NUNCA lança: um cookie adulterado ou um
 * `Accept-Language` esquisito precisa degradar para o próximo nível da cadeia,
 * não virar 500 na vitrine.
 *
 * `allowed` é o conjunto que a LOJA oferece, não a lista global: uma loja
 * monolíngue não deve servir inglês para o navegador de um turista.
 */
export function negotiateLocale(
  candidate: string | null | undefined,
  allowed: readonly Locale[] = SUPPORTED_LOCALES,
): Locale | null {
  if (!candidate) return null;
  const tag = candidate.trim();
  if (!tag) return null;

  // 1. Correspondência exata.
  if ((allowed as readonly string[]).includes(tag)) return tag as Locale;

  // 2. Alias declarado (pt-PT → pt-BR, es-MX → es-419).
  const alias = LOCALE_ALIASES[tag] ?? LOCALE_ALIASES[tag.toLowerCase()];
  if (alias && allowed.includes(alias)) return alias;

  // 3. Mesma língua, região diferente (es-BO → es-419 quando existe).
  const language = tag.split('-', 1)[0].toLowerCase();
  return allowed.find((l) => l.split('-', 1)[0].toLowerCase() === language) ?? null;
}

/**
 * Negocia um header `Accept-Language` inteiro, respeitando os fatores `q`.
 * Devolve `null` quando nada no header é atendível.
 */
export function negotiateAcceptLanguage(
  header: string | null | undefined,
  allowed: readonly Locale[] = SUPPORTED_LOCALES,
): Locale | null {
  if (!header) return null;

  const ranked = header
    .split(',')
    .slice(0, 20) // header hostil não vira trabalho ilimitado
    .map((part) => {
      const [tag, ...params] = part.split(';');
      const q = params
        .map((p) => /^\s*q=([\d.]+)\s*$/i.exec(p))
        .find(Boolean)?.[1];
      const quality = q === undefined ? 1 : Number.parseFloat(q);
      return {
        tag: tag.trim(),
        quality: Number.isFinite(quality) ? quality : 0,
      };
    })
    .filter((entry) => entry.tag && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality);

  for (const entry of ranked) {
    if (entry.tag === '*') return allowed[0] ?? null;
    const match = negotiateLocale(entry.tag, allowed);
    if (match) return match;
  }
  return null;
}
