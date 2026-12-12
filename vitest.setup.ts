import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

/*
 * jsdom não implementa `matchMedia`, e os componentes da vitrine consultam
 * `prefers-reduced-motion` no mount (ScrollReveal, Magnetic). Sem este stub,
 * renderizar qualquer seção da home no teste estoura antes da primeira
 * asserção. O default responde "não reduzir" — o mesmo que um navegador comum.
 */
// Testes de rota (`@vitest-environment node`) não têm `window`.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
}

/*
 * `next/font/local` só existe compilado pelo Next (o SWC troca a chamada pela
 * fonte já processada). No Vitest a função não existe; o stub devolve o mesmo
 * formato, com nomes de classe fixos — o suficiente para renderizar quem usa
 * fonte própria, como o cartão do pedido.
 */
vi.mock('next/font/local', () => ({
  default: () => ({
    className: 'font-local',
    variable: 'font-local-variable',
    style: { fontFamily: 'local' },
  }),
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
