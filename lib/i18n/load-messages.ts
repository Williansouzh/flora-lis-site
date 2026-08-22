import 'server-only'
import { DEFAULT_LOCALE, type Locale } from '@/types/i18n'

/**
 * Carrega o catálogo de um locale.
 *
 * Cache por PROCESSO, e não por request: o layout raiz é `force-dynamic` (por
 * causa do nonce CSP), então sem cache cada página releria e reanalisaria o
 * JSON. O catálogo é imutável dentro do processo.
 *
 * Quando o painel do superadmin entrar (Fase 4), é aqui que os overrides do
 * banco são mesclados sobre o baseline — e a falha desse fetch precisa cair
 * neste arquivo em vez de quebrar a página.
 */
const cache = new Map<Locale, Record<string, unknown>>()

const LOADERS: Record<Locale, () => Promise<{ default: Record<string, unknown> }>> = {
  'pt-BR': () => import('@/messages/pt-BR'),
  'en-US': () => import('@/messages/en-US'),
  'es-419': () => import('@/messages/es-419'),
}

export async function loadMessages(
  locale: Locale,
): Promise<Record<string, unknown>> {
  const cached = cache.get(locale)
  if (cached) return cached

  const load = LOADERS[locale] ?? LOADERS[DEFAULT_LOCALE]
  const { default: messages } = await load()
  cache.set(locale, messages)
  return messages
}
