import 'server-only'
import { apiFetch } from '@/lib/api/client'

/**
 * Baseline do catálogo DA API — as frases de e-mail e notificação.
 *
 * Vem por HTTP, e não por import, porque esses arquivos vivem na imagem da
 * API: o frontend não pode alcançá-los, e é a fronteira que o
 * `architecture:check` protege. Sem esta busca, traduzir um e-mail exigiria
 * um deploy — o que contradiz a decisão de produto de que quem traduz é o
 * superadmin, num painel.
 *
 * As chaves saem daqui JÁ PREFIXADAS com `api.`. Os dois catálogos dividem uma
 * coleção de overrides, e `errors.notFound` existe dos dois lados querendo
 * dizer coisas diferentes; o prefixo é o que os mantém separados no banco.
 */
const PREFIX = 'api.'

/*
 * Cache por processo, sem TTL. O baseline da API só muda em deploy — e um
 * deploy troca o processo. O que ele evita é um round-trip a cada navegação
 * dentro do painel de tradução.
 */
let cache: Record<string, string> | null = null

export async function apiBaselineMessages(): Promise<Record<string, string>> {
  if (cache) return cache

  try {
    // Sempre pt-BR: o baseline é o texto ORIGINAL, contra o qual se traduz.
    const { messages } = await apiFetch<{ messages: Record<string, string> }>(
      '/i18n/api-baseline?locale=pt-BR',
      { auth: 'admin' },
    )
    cache = Object.fromEntries(
      Object.entries(messages).map(([key, value]) => [
        `${PREFIX}${key}`,
        value,
      ]),
    )
    return cache
  } catch {
    /*
     * Falha em silêncio: o painel continua servindo as chaves da interface, e
     * some com as de e-mail. Uma API fora do ar não pode deixar o superadmin
     * sem conseguir traduzir NADA — e o `cache` fica vazio, então a próxima
     * navegação tenta de novo.
     */
    return {}
  }
}

/** Prefixo das chaves da API, para quem precisa distinguir as duas fontes. */
export function isApiKey(key: string): boolean {
  return key.startsWith(PREFIX)
}

/** Chave como a API a conhece, sem o prefixo de namespace. */
export function stripApiPrefix(key: string): string {
  return key.startsWith(PREFIX) ? key.slice(PREFIX.length) : key
}
