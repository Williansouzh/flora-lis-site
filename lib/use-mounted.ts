'use client'

import { useSyncExternalStore } from 'react'

const emptySubscribe = () => () => {}

/**
 * `true` só depois de hidratar, sem setState em efeito: o snapshot do
 * servidor é `false` e o do cliente é `true` — o React troca sozinho ao
 * montar, e o lint de efeitos (`react-hooks/set-state-in-effect`) não tem o
 * que reclamar.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}
