import { SUPPORTED_LOCALES, type Locale } from '@/types/i18n'

/**
 * Negociação de tag BCP-47. ESPELHA `api/src/common/i18n/locales.ts` — as duas
 * listas precisam concordar, e o gate `i18n:check` verifica isso no CI.
 *
 * `es-419` é o espanhol latino-americano (código CLDR): cobre Cone Sul,
 * Colômbia e México com um catálogo só. `es-ES` cai nele conscientemente — o
 * peninsular recebendo o latino é um desalinhamento leve, e muito melhor do
 * que cair em português.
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
}

/**
 * Resolve UM candidato contra os locales permitidos.
 *
 * Devolve `null` quando não há correspondência — NUNCA lança. Um cookie
 * adulterado ou um `?locale=../../etc/passwd` precisa degradar para o próximo
 * nível da cadeia, não virar 500 na vitrine.
 *
 * `allowed` é o que a LOJA oferece, não a lista global: uma loja monolíngue
 * não deve servir inglês só porque o navegador de um turista pediu.
 */
export function negotiateLocale(
  candidate: string | null | undefined,
  allowed: readonly Locale[] = SUPPORTED_LOCALES,
): Locale | null {
  if (!candidate) return null
  const tag = candidate.trim()
  if (!tag) return null

  if ((allowed as readonly string[]).includes(tag)) return tag as Locale

  const alias = LOCALE_ALIASES[tag] ?? LOCALE_ALIASES[tag.toLowerCase()]
  if (alias && allowed.includes(alias)) return alias

  const language = tag.split('-', 1)[0].toLowerCase()
  return (
    allowed.find((l) => l.split('-', 1)[0].toLowerCase() === language) ?? null
  )
}

/** Negocia um header `Accept-Language` inteiro, respeitando os fatores `q`. */
export function negotiateAcceptLanguage(
  header: string | null | undefined,
  allowed: readonly Locale[] = SUPPORTED_LOCALES,
): Locale | null {
  if (!header) return null

  const ranked = header
    .split(',')
    // Header hostil não vira trabalho ilimitado no edge.
    .slice(0, 20)
    .map((part) => {
      const [tag, ...params] = part.split(';')
      const q = params
        .map((p) => /^\s*q=([\d.]+)\s*$/i.exec(p))
        .find(Boolean)?.[1]
      const quality = q === undefined ? 1 : Number.parseFloat(q)
      return {
        tag: tag.trim(),
        quality: Number.isFinite(quality) ? quality : 0,
      }
    })
    .filter((entry) => entry.tag && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality)

  for (const entry of ranked) {
    if (entry.tag === '*') return allowed[0] ?? null
    const match = negotiateLocale(entry.tag, allowed)
    if (match) return match
  }
  return null
}
