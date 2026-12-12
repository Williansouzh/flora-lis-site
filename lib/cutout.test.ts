// @vitest-environment node
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import {
  CutoutNoSubjectError,
  CutoutUnavailableError,
  finalizeCutout,
  isCutoutEnabled,
  requestCutout,
} from './cutout'

/**
 * PNG RGBA 200x200: fundo transparente e um disco opaco de 60x60 no meio. É um
 * disco (e não um quadrado) de propósito: depois do corte, um recorte sem nenhum
 * pixel transparente perderia o canal alpha no WebP — o que não acontece com um
 * buquê de verdade, de borda irregular.
 */
async function pngWithSubject(): Promise<Buffer> {
  const subject = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><circle cx="30" cy="30" r="30" fill="#d81b60"/></svg>',
    ),
  )
    .png()
    .toBuffer()
  return sharp({
    create: {
      width: 200,
      height: 200,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: subject, left: 70, top: 80 }])
    .png()
    .toBuffer()
}

async function fullyTransparentPng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 100,
      height: 100,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toBuffer()
}

describe('isCutoutEnabled', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('fica desligado sem CUTOUT_SERVICE_URL', () => {
    vi.stubEnv('CUTOUT_SERVICE_URL', '')
    expect(isCutoutEnabled()).toBe(false)
  })

  it('liga quando a URL do serviço está definida', () => {
    vi.stubEnv('CUTOUT_SERVICE_URL', 'http://cutout:8090')
    expect(isCutoutEnabled()).toBe(true)
  })
})

describe('requestCutout', () => {
  beforeEach(() => {
    vi.stubEnv('CUTOUT_SERVICE_URL', 'http://cutout:8090/')
    vi.stubEnv('CUTOUT_SERVICE_TOKEN', 'segredo')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('envia a imagem ao serviço com o token e devolve o PNG', async () => {
    const reply = Buffer.from('png-bytes')
    const fetchMock = vi.fn().mockResolvedValue(new Response(reply, { status: 200 }))

    const out = await requestCutout(Buffer.from('foto'), fetchMock)

    expect(out.equals(reply)).toBe(true)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://cutout:8090/cutout')
    expect(init.method).toBe('POST')
    expect(init.headers['x-cutout-token']).toBe('segredo')
  })

  it('não manda cabeçalho de token quando não há token configurado', async () => {
    vi.stubEnv('CUTOUT_SERVICE_TOKEN', '')
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(Buffer.from('x'), { status: 200 }))
    await requestCutout(Buffer.from('foto'), fetchMock)
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('x-cutout-token')
  })

  it('vira "indisponível" quando o serviço não está configurado', async () => {
    vi.stubEnv('CUTOUT_SERVICE_URL', '')
    await expect(requestCutout(Buffer.from('foto'), vi.fn())).rejects.toBeInstanceOf(
      CutoutUnavailableError,
    )
  })

  it('vira "indisponível" quando a rede falha', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
    await expect(requestCutout(Buffer.from('foto'), fetchMock)).rejects.toBeInstanceOf(
      CutoutUnavailableError,
    )
  })

  it('vira "indisponível" quando o serviço responde erro', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('no', { status: 500 }))
    await expect(requestCutout(Buffer.from('foto'), fetchMock)).rejects.toBeInstanceOf(
      CutoutUnavailableError,
    )
  })

  it('rejeita resposta vazia', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    await expect(requestCutout(Buffer.from('foto'), fetchMock)).rejects.toBeInstanceOf(
      CutoutUnavailableError,
    )
  })
})

describe('finalizeCutout', () => {
  it('corta a margem transparente e grava WebP com alpha', async () => {
    const result = await finalizeCutout(await pngWithSubject())

    expect(result.width).toBe(60)
    expect(result.height).toBe(60)
    const meta = await sharp(result.buffer).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.hasAlpha).toBe(true)
    expect(meta.width).toBe(60)
  })

  it('recusa quando não sobrou produto na foto', async () => {
    await expect(finalizeCutout(await fullyTransparentPng())).rejects.toBeInstanceOf(
      CutoutNoSubjectError,
    )
  })

  it('recusa bytes que não são uma imagem', async () => {
    await expect(finalizeCutout(Buffer.from('nada'))).rejects.toBeInstanceOf(
      CutoutUnavailableError,
    )
  })
})
