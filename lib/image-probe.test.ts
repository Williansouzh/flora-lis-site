import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'

vi.mock('server-only', () => ({}))

import {
  analyzePixels,
  clearProbeCache,
  probeImage,
  resolveProbeUrl,
} from './image-probe'

const SIDE = 48

/** Imagem RGBA SIDE×SIDE: `paint(x, y)` devolve [r,g,b,a]. */
function make(paint: (x: number, y: number) => [number, number, number, number]) {
  const raw = new Uint8Array(SIDE * SIDE * 4)
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) raw.set(paint(x, y), (y * SIDE + x) * 4)
  return raw
}
const disc = (rgb: [number, number, number]) =>
  make((x, y) => {
    const d = Math.hypot(x - SIDE / 2, y - SIDE / 2)
    return d < SIDE * 0.3 ? [...rgb, 255] : [0, 0, 0, 0]
  })

describe('analyzePixels', () => {
  it('reconhece recorte (fundo transparente) e a cor do buquê', () => {
    const probe = analyzePixels(disc([200, 20, 40]), SIDE * SIDE)
    expect(probe.cutout).toBe(true)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(probe.color!.slice(i, i + 2), 16))
    expect(r).toBeGreaterThan(g + 60)
    expect(r).toBeGreaterThan(b + 60)
  })

  it('foto opaca não é recorte, mas ainda tem cor', () => {
    const probe = analyzePixels(make(() => [30, 60, 200, 255]), SIDE * SIDE)
    expect(probe.cutout).toBe(false)
    const [r, , b] = [1, 3, 5].map((i) => parseInt(probe.color!.slice(i, i + 2), 16))
    expect(b).toBeGreaterThan(r + 60)
  })

  it('cinza, branco e preto não inventam cor', () => {
    expect(analyzePixels(make(() => [128, 128, 128, 255]), SIDE * SIDE).color).toBeNull()
    expect(analyzePixels(make(() => [250, 250, 250, 255]), SIDE * SIDE).color).toBeNull()
    expect(analyzePixels(make(() => [10, 10, 10, 255]), SIDE * SIDE).color).toBeNull()
  })

  it('uma sombra transparente nas bordas (poucos pixels) não vira recorte', () => {
    const raw = make((x, y) => (x === 0 && y < 3 ? [0, 0, 0, 0] : [200, 20, 40, 255]))
    expect(analyzePixels(raw, SIDE * SIDE).cutout).toBe(false)
  })

  it('ignora pixels semitransparentes (borda suavizada) ao escolher a cor', () => {
    const raw = make((x) => (x < 24 ? [200, 20, 40, 255] : [20, 200, 60, 150]))
    const probe = analyzePixels(raw, SIDE * SIDE)
    const [r, g] = [1, 3].map((i) => parseInt(probe.color!.slice(i, i + 2), 16))
    expect(r).toBeGreaterThan(g)
  })
})

describe('resolveProbeUrl', () => {
  it('troca /uploads/<loja>/<arquivo> pelo endereço no CDN', () => {
    expect(resolveProbeUrl('/uploads/abc-1/x.webp', 'https://cdn.exemplo.dev/')).toBe(
      'https://cdn.exemplo.dev/uploads/abc-1/x.webp',
    )
  })
  it('deixa URL https passar e recusa o que não consegue resolver', () => {
    expect(resolveProbeUrl('https://img.exemplo.dev/a.webp', undefined)).toBe('https://img.exemplo.dev/a.webp')
    expect(resolveProbeUrl('/uploads/abc/x.webp', undefined)).toBeNull()
    expect(resolveProbeUrl('/uploads/x.webp', 'https://cdn.exemplo.dev')).toBeNull()
    expect(resolveProbeUrl('/uploads/../../etc/passwd', 'https://cdn.exemplo.dev')).toBeNull()
    expect(resolveProbeUrl('http://inseguro.dev/a.webp', 'https://cdn.exemplo.dev')).toBeNull()
  })
})

describe('probeImage', () => {
  beforeEach(() => {
    clearProbeCache()
    vi.stubEnv('S3_BASE_URL', 'https://cdn.exemplo.dev')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  async function webpDisc() {
    return sharp(Buffer.from(disc([200, 20, 40])), { raw: { width: SIDE, height: SIDE, channels: 4 } })
      .webp()
      .toBuffer()
  }

  it('baixa uma vez e responde do cache nas próximas', async () => {
    const body = await webpDisc()
    const fetchMock = vi.fn().mockImplementation(async () => new Response(body, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const a = await probeImage('/uploads/loja-1/a.webp')
    const b = await probeImage('/uploads/loja-1/a.webp')
    expect(a.cutout).toBe(true)
    expect(b).toEqual(a)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('pedidos simultâneos da mesma foto compartilham o mesmo download', async () => {
    const body = await webpDisc()
    const fetchMock = vi.fn().mockImplementation(async () => new Response(body, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await Promise.all([probeImage('/uploads/loja-1/b.webp'), probeImage('/uploads/loja-1/b.webp')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falha de rede, 404 e arquivo estranho viram "foto comum" sem derrubar a home', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')))
    expect(await probeImage('/uploads/loja-1/c.webp')).toEqual({ cutout: false, color: null })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nao existe', { status: 404 })))
    expect(await probeImage('/uploads/loja-1/d.webp')).toEqual({ cutout: false, color: null })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('isto não é imagem', { status: 200 })))
    expect(await probeImage('/uploads/loja-1/e.webp')).toEqual({ cutout: false, color: null })
  })

  it('não guarda a falha: a próxima visita tenta de novo', async () => {
    const body = await webpDisc()
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockImplementation(async () => new Response(body, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    expect((await probeImage('/uploads/loja-1/f.webp')).cutout).toBe(false)
    expect((await probeImage('/uploads/loja-1/f.webp')).cutout).toBe(true)
  })

  it('recusa arquivo grande demais sem processar', async () => {
    const huge = new Response('x', { status: 200, headers: { 'content-length': String(10 * 1024 * 1024) } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(huge))
    expect(await probeImage('/uploads/loja-1/g.webp')).toEqual({ cutout: false, color: null })
  })

  it('URL que não dá para resolver nem chega a fazer rede', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await probeImage('/images/hero.png')).toEqual({ cutout: false, color: null })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
