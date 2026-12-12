// @vitest-environment node
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => ({
  saveImage: vi.fn(
    async () =>
      '/uploads/6b1b5449c14141b41a69af98/5d1c3a9e-2b7f-4c60-8e1d-9a4f6b2c3d11.webp',
  ),
}))
const session = vi.hoisted(() => ({
  tenantId: '6b1b5449c14141b41a69af98' as string | undefined,
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/api/route-helpers', () => ({
  withAdminSession:
    (handler: (args: { request: Request; session: unknown }) => Promise<Response>) =>
    (request: Request) =>
      handler({ request, session: { tenantId: session.tenantId } }),
}))
vi.mock('@/lib/storage', () => ({
  ...storage,
  UploadQuotaExceededError: class UploadQuotaExceededError extends Error {
    constructor() {
      super('A quota de armazenamento de arquivos desta loja foi atingida.')
    }
  },
}))

import { GET, POST } from './route'

/** Foto de produto comum (sem transparência). */
async function photo() {
  const buffer = await sharp({
    create: { width: 300, height: 200, channels: 3, background: '#ccc' },
  })
    .jpeg()
    .toBuffer()
  return new File([new Uint8Array(buffer)], 'buque.jpg', { type: 'image/jpeg' })
}

/** O que o serviço de recorte devolveria: disco opaco sobre fundo transparente. */
async function servicePng() {
  const disc = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="40" fill="#d81b60"/></svg>',
    ),
  )
    .png()
    .toBuffer()
  return sharp({
    create: { width: 300, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: disc, left: 110, top: 60 }])
    .png()
    .toBuffer()
}

async function send(file?: File) {
  const form = new FormData()
  if (file) form.set('file', file)
  const response = await POST(
    new Request('http://localhost/api/admin/upload/cutout', { method: 'POST', body: form }),
    { params: Promise.resolve({}) } as never,
  )
  return { status: response.status, body: await response.json() }
}

function serviceReplies(body: BodyInit | null, status = 200) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })))
}

beforeEach(() => {
  vi.clearAllMocks()
  session.tenantId = '6b1b5449c14141b41a69af98'
  vi.stubEnv('CUTOUT_SERVICE_URL', 'http://cutout:8090')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('GET /api/admin/upload/cutout', () => {
  it('informa que o recurso está ligado quando há serviço', async () => {
    const res = await GET(new Request('http://localhost/x'), { params: Promise.resolve({}) } as never)
    expect(await res.json()).toEqual({ enabled: true })
  })

  it('informa que está desligado sem serviço', async () => {
    vi.stubEnv('CUTOUT_SERVICE_URL', '')
    const res = await GET(new Request('http://localhost/x'), { params: Promise.resolve({}) } as never)
    expect(await res.json()).toEqual({ enabled: false })
  })
})

describe('POST /api/admin/upload/cutout', () => {
  it('recorta, grava o WebP com transparência e devolve a URL', async () => {
    serviceReplies(new Uint8Array(await servicePng()))
    const { status, body } = await send(await photo())

    expect(status).toBe(201)
    expect(body).toMatchObject({ url: expect.stringMatching(/\.webp$/), cutout: true })
    expect(body.width).toBe(80)
    expect(body.height).toBe(80)

    const saved = (storage.saveImage.mock.calls[0] as unknown as [Buffer, string])[0]
    const meta = await sharp(saved).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.hasAlpha).toBe(true)
    expect(storage.saveImage).toHaveBeenCalledWith(expect.any(Buffer), '6b1b5449c14141b41a69af98')
  })

  it('responde 501 quando o serviço não está habilitado', async () => {
    vi.stubEnv('CUTOUT_SERVICE_URL', '')
    const { status } = await send(await photo())
    expect(status).toBe(501)
    expect(storage.saveImage).not.toHaveBeenCalled()
  })

  it('responde 400 sem arquivo', async () => {
    const { status } = await send()
    expect(status).toBe(400)
  })

  it('não chama o serviço com arquivo que não é imagem', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { status } = await send(new File(['não sou imagem'], 'x.jpg', { type: 'image/jpeg' }))
    expect(status).toBe(415)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(storage.saveImage).not.toHaveBeenCalled()
  })

  it('responde 422 quando o recorte não deixa produto', async () => {
    const empty = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer()
    serviceReplies(new Uint8Array(empty))
    const { status, body } = await send(await photo())
    expect(status).toBe(422)
    expect(body.error).toMatch(/produto/i)
    expect(storage.saveImage).not.toHaveBeenCalled()
  })

  it('responde 503 quando o serviço cai', async () => {
    serviceReplies('erro', 500)
    const { status } = await send(await photo())
    expect(status).toBe(503)
    expect(storage.saveImage).not.toHaveBeenCalled()
  })

  it('responde 403 se a sessão não tem loja', async () => {
    session.tenantId = undefined
    const { status } = await send(await photo())
    expect(status).toBe(403)
  })
})
