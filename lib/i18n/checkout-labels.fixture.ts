import ptBR from '@/messages/pt-BR'
import { checkoutLabelsFrom } from './checkout-labels-resolve'

/**
 * Os textos do checkout montados a partir do CATÁLOGO REAL, para testes.
 *
 * Montar o objeto à mão no teste o faria passar com chaves que não existem —
 * exatamente o defeito que ele deveria pegar. Aqui uma chave ausente lança na
 * hora, dizendo qual.
 */
function lookup(key: string, params?: Record<string, string>): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      ptBR.orders.checkout,
    )
  if (typeof value !== 'string') throw new Error(`chave ausente: ${key}`)
  return Object.entries(params ?? {}).reduce(
    (text, [name, replacement]) => text.replace(`{${name}}`, replacement),
    value,
  )
}

/*
 * O `raw` devolve a mensagem sem tocar nos `{placeholders}` — as três frases
 * que dependem de valor digitado pelo cliente descem como template e são
 * interpoladas no componente. Sem isto o fixture entregaria a frase já
 * resolvida e o teste deixaria de exercitar a interpolação.
 */
export const CHECKOUT_LABELS_FIXTURE = checkoutLabelsFrom(lookup, (key) =>
  lookup(key),
)
