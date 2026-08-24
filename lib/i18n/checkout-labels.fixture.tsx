import { Fragment } from 'react'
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
 * O `<b>` do catálogo vira elemento de verdade, como o next-intl faria. Sem
 * isto o teste veria a tag literal no meio do texto e passaria a afirmar algo
 * que o usuário nunca vê.
 */
function rich(key: string, params: Record<string, string>) {
  const parts = lookup(key, params).split(/<b>|<\/b>/)
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <strong key={index}>{part}</strong>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  )
}

export const CHECKOUT_LABELS_FIXTURE = checkoutLabelsFrom(lookup, rich)
