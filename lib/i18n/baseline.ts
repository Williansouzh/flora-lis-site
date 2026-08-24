import { createHash } from 'node:crypto'
import ptBR from '@/messages/pt-BR'

/**
 * O catálogo baseline, achatado em `chave completa → texto`.
 *
 * É a FONTE da forma das chaves. O painel do superadmin traduz o que existe
 * aqui e nada além — se pudesse inventar chaves, elas não estariam no tipo
 * `Messages`, nenhum `t()` as referenciaria, e o gate de CI não teria como
 * verificá-las. Criar chave continua sendo ação de desenvolvedor, por PR.
 */
let cache: Record<string, string> | null = null

function flatten(
  value: unknown,
  prefix: string,
  out: Record<string, string>,
): void {
  if (typeof value === 'string') {
    out[prefix] = value
    return
  }
  if (!value || typeof value !== 'object') return
  for (const [key, child] of Object.entries(value)) {
    flatten(child, prefix ? `${prefix}.${key}` : key, out)
  }
}

export function baselineMessages(): Record<string, string> {
  if (!cache) {
    const flat: Record<string, string> = {}
    flatten(ptBR, '', flat)
    cache = flat
  }
  return cache
}

/**
 * Identidade do texto original no momento da tradução.
 *
 * Guardado junto do override para que, quando o desenvolvedor reescrever o
 * pt-BR, o painel saiba dizer que a tradução ficou para trás. Sem isso o
 * catálogo apodrece em silêncio: o texto novo em português convive com a
 * tradução do texto antigo, e ninguém percebe.
 */
export function hashBaseline(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

/**
 * Namespaces de primeiro e segundo nível, para a navegação do painel.
 *
 * Aceita chaves de qualquer uma das duas fontes — a interface, em arquivo, e a
 * API, buscada por HTTP. Os grupos `api.*` aparecem no mesmo `<select>`: para
 * quem traduz, "o assunto do e-mail de OTP" não é uma categoria diferente de
 * "o título da tela de pedidos".
 */
export function baselineNamespaces(extraKeys: Iterable<string> = []): string[] {
  const groups = new Set<string>()
  const keys = [...Object.keys(baselineMessages()), ...extraKeys]
  for (const key of keys) {
    const parts = key.split('.')
    // Dois níveis onde o primeiro sozinho seria genérico demais para navegar.
    if (parts.length >= 3 && (parts[0] === 'admin' || parts[0] === 'api')) {
      groups.add(`${parts[0]}.${parts[1]}`)
    } else groups.add(parts[0])
  }
  return [...groups].sort()
}
