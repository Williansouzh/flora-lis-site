'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/**
 * Fade-up do conteúdo a cada navegação.
 *
 * O truque é o `key={pathname}`: o React descarta e remonta a subárvore quando
 * a rota muda, então a animação de entrada do CSS dispara sozinha — sem estado,
 * sem timers e sem biblioteca de transição.
 *
 * Não usa a View Transitions API porque, no Next 16, a integração depende de
 * `experimental.viewTransition` + o `<ViewTransition>` do React, que só existe
 * no canal experimental. Trocar o React do projeto por causa de um fade seria
 * um péssimo negócio.
 */
export function RouteTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  return (
    <div key={pathname} className="route-transition">
      {children}
    </div>
  )
}
