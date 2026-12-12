import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PetalFall } from './petal-fall'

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

/** Contexto 2D falso: o jsdom não implementa canvas. */
function fakeContext() {
  return new Proxy(
    {},
    { get: () => vi.fn(), set: () => true },
  ) as unknown as CanvasRenderingContext2D
}

describe('PetalFall', () => {
  let getContext: ReturnType<typeof vi.spyOn>
  let raf: ReturnType<typeof vi.fn>

  beforeEach(() => {
    getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(fakeContext() as never)
    raf = vi.fn().mockReturnValue(1)
    vi.stubGlobal('requestAnimationFrame', raf)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('é decorativo: escondido de leitor de tela e sem capturar toque', () => {
    mockReducedMotion(false)
    const { getByTestId } = render(<PetalFall />)
    const canvas = getByTestId('petal-fall')
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas.className).toContain('pointer-events-none')
  })

  it('começa a animar quando nada o impede', () => {
    mockReducedMotion(false)
    render(<PetalFall />)
    expect(getContext).toHaveBeenCalled()
    expect(raf).toHaveBeenCalled()
  })

  it('não anima se o sistema pede menos movimento', () => {
    mockReducedMotion(true)
    render(<PetalFall />)
    expect(raf).not.toHaveBeenCalled()
  })

  it('não anima numa loja com animações desligadas (tom Sóbrio)', () => {
    mockReducedMotion(false)
    render(
      <div data-motion="off">
        <PetalFall />
      </div>,
    )
    expect(raf).not.toHaveBeenCalled()
  })

  it('anima numa loja com animação sutil', () => {
    mockReducedMotion(false)
    render(
      <div data-motion="subtle">
        <PetalFall />
      </div>,
    )
    expect(raf).toHaveBeenCalled()
  })

  it('cancela o quadro agendado ao sair da tela', () => {
    mockReducedMotion(false)
    const { unmount } = render(<PetalFall />)
    unmount()
    expect(cancelAnimationFrame).toHaveBeenCalledWith(1)
  })
})
