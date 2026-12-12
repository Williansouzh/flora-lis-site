import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PetalField } from './petal-field'

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

/** Contêiner com tamanho: o jsdom devolve 0 para clientWidth/Height. */
function withSize(width = 390, height = 640) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
}

const PALETTE = ['#f4a3b5', '#fbd5de', '#c1274e', '#f1d9a0']

describe('PetalField', () => {
  let raf: ReturnType<typeof vi.fn>
  let observed: ReturnType<typeof vi.fn<(...args: unknown[]) => void>>

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      new Proxy({}, { get: () => vi.fn(), set: () => true }) as never,
    )
    raf = vi.fn().mockReturnValue(7)
    observed = vi.fn<(...args: unknown[]) => void>()
    vi.stubGlobal('requestAnimationFrame', raf)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    // O IntersectionObserver falso já avisa "visível" assim que observa.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {}
        observe = (...a: unknown[]) => {
          observed(...a)
          this.cb([{ isIntersecting: true }])
        }
        disconnect = vi.fn()
      },
    )
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn() })
    withSize()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('é decorativo: escondido de leitor de tela', () => {
    mockReducedMotion(false)
    const { getByTestId } = render(<div><PetalField palette={PALETTE} /></div>)
    expect(getByTestId('petal-field')).toHaveAttribute('aria-hidden', 'true')
  })

  it('anima quando está visível e nada impede', () => {
    mockReducedMotion(false)
    render(<div><PetalField palette={PALETTE} /></div>)
    expect(raf).toHaveBeenCalled()
  })

  it('não anima com prefers-reduced-motion', () => {
    mockReducedMotion(true)
    render(<div><PetalField palette={PALETTE} /></div>)
    expect(raf).not.toHaveBeenCalled()
  })

  it('não anima numa loja com animações desligadas', () => {
    mockReducedMotion(false)
    render(<div data-motion="off"><PetalField palette={PALETTE} /></div>)
    expect(raf).not.toHaveBeenCalled()
  })

  it('não anima se o contêiner não tem tamanho', () => {
    mockReducedMotion(false)
    withSize(0, 0)
    render(<div><PetalField palette={PALETTE} /></div>)
    expect(raf).not.toHaveBeenCalled()
  })

  it('cancela o quadro agendado ao sair da tela', () => {
    mockReducedMotion(false)
    const { unmount } = render(<div><PetalField palette={PALETTE} /></div>)
    unmount()
    expect(cancelAnimationFrame).toHaveBeenCalledWith(7)
  })
})
