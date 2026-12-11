import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductGallery } from './product-gallery'

vi.mock('@/components/ui/smart-image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  SmartImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

const video = {
  url: '/uploads/6b1b5449c14141b41a69af98/0b9f2c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10.mp4',
  posterUrl: '/uploads/6b1b5449c14141b41a69af98/5d1c3a9e-2b7f-4c60-8e1d-9a4f6b2c3d11.webp',
  durationSec: 18,
}

const labels = { viewVideo: (n: number) => `Ver vídeo ${n} de Buquê`, videoAlt: 'Vídeo de Buquê' }

type IOCallback = (entries: { isIntersecting: boolean }[]) => void
let observed: { callback: IOCallback; disconnect: ReturnType<typeof vi.fn> } | null = null
const play = vi.fn(() => Promise.resolve())
const pause = vi.fn()
let reduced = false

beforeEach(() => {
  observed = null
  reduced = false
  play.mockClear()
  pause.mockClear()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn()
      constructor(callback: IOCallback) {
        observed = { callback, disconnect: this.disconnect }
      }
      observe() {}
      unobserve() {}
    },
  )
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: reduced && query.includes('reduce'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play })
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pause })
})

afterEach(() => vi.unstubAllGlobals())

function mount(props: Partial<React.ComponentProps<typeof ProductGallery>> = {}) {
  return render(
    <ProductGallery images={['/a.webp', '/b.webp']} videos={[video]} name="Buquê" soldOut={false} labels={labels} {...props} />,
  )
}

describe('ProductGallery com vídeo', () => {
  it('sem vídeos, continua só com fotos e sem elemento de vídeo', () => {
    const { container } = mount({ videos: undefined })
    expect(container.querySelector('video')).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })

  it('lista fotos e depois os vídeos nas miniaturas, com o pôster', () => {
    mount()
    expect(screen.getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Ver vídeo 1 de Buquê' })).toBeInTheDocument()
  })

  it('só uma mídia no total: sem miniaturas', () => {
    mount({ images: ['/a.webp'], videos: [] })
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('o vídeo nasce mudo, em laço, inline, sem pré-carga e com pôster', () => {
    const { container } = mount()
    expect(container.querySelector('video')).toBeNull() // foto primeiro: nada baixado
    fireEvent.click(screen.getByRole('button', { name: 'Ver vídeo 1 de Buquê' }))
    const el = container.querySelector('video') as HTMLVideoElement
    expect(el).not.toBeNull()
    expect(el.muted).toBe(true)
    expect(el.loop).toBe(true)
    expect(el.getAttribute('playsinline')).not.toBeNull()
    expect(el.getAttribute('preload')).toBe('none')
    expect(el.getAttribute('poster')).toBe(video.posterUrl)
    expect(el.controls).toBe(false)
  })

  it('toca só enquanto está visível e pausa ao sair da tela', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Ver vídeo 1 de Buquê' }))
    expect(play).not.toHaveBeenCalled() // ainda fora da tela
    observed!.callback([{ isIntersecting: true }])
    expect(play).toHaveBeenCalledTimes(1)
    observed!.callback([{ isIntersecting: false }])
    expect(pause).toHaveBeenCalledTimes(1)
  })

  it('com prefers-reduced-motion não toca sozinho e mostra os controles', () => {
    reduced = true
    const { container } = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Ver vídeo 1 de Buquê' }))
    expect(observed).toBeNull()
    expect((container.querySelector('video') as HTMLVideoElement).controls).toBe(true)
    expect(play).not.toHaveBeenCalled()
  })

  it('voltar para a foto desmonta o vídeo e desliga o observador', () => {
    const { container } = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Ver vídeo 1 de Buquê' }))
    const disconnect = observed!.disconnect
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto 1 de Buquê' }))
    expect(container.querySelector('video')).toBeNull()
    expect(disconnect).toHaveBeenCalled()
  })

  it('a área principal mantém a mesma proporção para foto e vídeo (sem pulo)', () => {
    const { container } = mount()
    const frame = () => container.querySelector('.aspect-square') as HTMLElement
    expect(frame()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver vídeo 1 de Buquê' }))
    expect(frame()).not.toBeNull()
  })
})
