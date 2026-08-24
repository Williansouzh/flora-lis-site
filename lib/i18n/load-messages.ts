import 'server-only'
import { DEFAULT_LOCALE, type Locale } from '@/types/i18n'
import { recordI18nError } from './telemetry'

/**
 * Carrega o catálogo de um locale: baseline em arquivo + overrides do painel.
 *
 * Cache por PROCESSO, e não por request: o layout raiz é `force-dynamic` (por
 * causa do nonce CSP), então sem cache cada página releria o JSON e buscaria os
 * overrides de novo.
 */
const cache = new Map<Locale, { messages: Messages; at: number }>()

/** Janela curta: o painel publica sem deploy, então o catálogo tem de girar. */
const TTL_MS = 60_000

type Messages = Record<string, unknown>

const LOADERS: Record<Locale, () => Promise<{ default: Messages }>> = {
  'pt-BR': () => import('@/messages/pt-BR'),
  'en-US': () => import('@/messages/en-US'),
  'es-419': () => import('@/messages/es-419'),
}

/**
 * Aplica `chave.completa → texto` sobre a árvore do baseline.
 *
 * Cria uma cópia rasa por nível em vez de mutar: o objeto importado do módulo
 * é compartilhado entre requests, e escrever nele vazaria o override de um
 * locale para o processo inteiro.
 */
function applyOverrides(
  base: Messages,
  overrides: Record<string, string>,
): Messages {
  const merged: Messages = { ...base }

  for (const [path, value] of Object.entries(overrides)) {
    const parts = path.split('.')
    let node = merged
    let ok = true

    for (const segment of parts.slice(0, -1)) {
      const child = node[segment]
      if (!child || typeof child !== 'object') {
        // Chave que não existe mais no baseline (removida num deploy).
        ok = false
        break
      }
      node[segment] = { ...(child as Messages) }
      node = node[segment] as Messages
    }

    if (ok) node[parts[parts.length - 1]] = value
  }

  return merged
}

/**
 * Busca os overrides publicados. Falha aqui NUNCA quebra a página.
 *
 * O baseline em arquivo é a rede de segurança, e é exatamente por isso que ele
 * continua existindo mesmo com o painel no ar: API fora, timeout ou resposta
 * malformada resultam em "sem overrides", não em tela quebrada. O custo é
 * servir texto desatualizado por até um TTL — muito melhor que o contrário.
 */
async function fetchOverrides(locale: Locale): Promise<Record<string, string>> {
  const apiUrl = process.env.API_URL ?? 'http://localhost:4000/api/v1'
  try {
    const response = await fetch(
      `${apiUrl}/i18n/overrides?locale=${encodeURIComponent(locale)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(3000) },
    )
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = (await response.json()) as {
      data?: { messages?: Record<string, string> }
    }
    return payload.data?.messages ?? {}
  } catch (error) {
    recordI18nError(
      'OVERRIDES_UNAVAILABLE',
      `overrides de ${locale} indisponíveis: ${
        error instanceof Error ? error.message : 'erro desconhecido'
      }`,
    )
    return {}
  }
}

export async function loadMessages(locale: Locale): Promise<Messages> {
  const cached = cache.get(locale)
  if (cached && Date.now() - cached.at < TTL_MS) return cached.messages

  const load = LOADERS[locale] ?? LOADERS[DEFAULT_LOCALE]
  const [{ default: baseline }, overrides] = await Promise.all([
    load(),
    fetchOverrides(locale),
  ])

  const messages = Object.keys(overrides).length
    ? applyOverrides(baseline, overrides)
    : baseline

  cache.set(locale, { messages, at: Date.now() })
  return messages
}
