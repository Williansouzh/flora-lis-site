// @vitest-environment node
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeMp4 } from '@/lib/testing/video-fixtures'
import { MAX_UPLOAD_BYTES } from '@/lib/upload-config'

const storage = vi.hoisted(() => ({
  saveImage: vi.fn(async () => '/uploads/6b1b5449c14141b41a69af98/5d1c3a9e-2b7f-4c60-8e1d-9a4f6b2c3d11.webp'),
  saveVideo: vi.fn(async () => '/uploads/6b1b5449c14141b41a69af98/0b9f2c1e-7a4d-4f3e-9c1a-2d5b8e6f7a10.mp4'),
  removeUpload: vi.fn(async () => undefined),
}))
const session = vi.hoisted(() => ({ tenantId: '6b1b5449c14141b41a69af98' as string | undefined }))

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

import { UploadQuotaExceededError } from '@/lib/storage'
import { POST } from './route'

async function posterFile() {
  const buffer = await sharp({ create: { width: 64, height: 96, channels: 3, background: '#a33' } })
    .jpeg()
    .toBuffer()
  return new File([new Uint8Array(buffer)], 'capa.jpg', { type: 'image/jpeg' })
}

const videoFile = (bytes: Buffer, name = 'v.mp4') =>
  new File([new Uint8Array(bytes)], name, { type: 'video/mp4' })

async function send(form: FormData) {
  const response = await POST(new Request('http://localhost/api/admin/upload/video', { method: 'POST', body: form }), {
    params: Promise.resolve({}),
  } as never)
  return { status: response.status, body: await response.json() }
}

beforeEach(() => {
  vi.clearAllMocks()
  session.tenantId = '6b1b5449c14141b41a69af98'
})

describe('POST /api/admin/upload/video', () => {
  it('grava vídeo e pôster e devolve as URLs e a duração', async () => {
    const form = new FormData()
    form.set('file', videoFile(makeMp4({ durationSec: 18.4 })))
    form.set('poster', await posterFile())
    const { status, body } = await send(form)
    expect(status).toBe(201)
    expect(body).toMatchObject({
      url: expect.stringMatching(/\.mp4$/),
      posterUrl: expect.stringMatching(/\.webp$/),
      durationSec: 18.4,
    })
    expect(storage.saveImage).toHaveBeenCalledTimes(1)
    expect(storage.saveVideo).toHaveBeenCalledTimes(1)
  })

  it('pede o vídeo e o pôster', async () => {
    const onlyPoster = new FormData()
    onlyPoster.set('poster', await posterFile())
    expect((await send(onlyPoster)).status).toBe(400)

    const onlyVideo = new FormData()
    onlyVideo.set('file', videoFile(makeMp4()))
    const { status, body } = await send(onlyVideo)
    expect(status).toBe(400)
    expect(body.error).toMatch(/pôster/)
  })

  it('recusa vídeo acima de 30 s sem gravar nada', async () => {
    const form = new FormData()
    form.set('file', videoFile(makeMp4({ durationSec: 45 })))
    form.set('poster', await posterFile())
    const { status, body } = await send(form)
    expect(status).toBe(422)
    expect(body.error).toMatch(/máximo é 30/)
    expect(storage.saveImage).not.toHaveBeenCalled()
    expect(storage.saveVideo).not.toHaveBeenCalled()
  })

  it('recusa vídeo acima de 8 MB com 413', async () => {
    const form = new FormData()
    form.set('file', videoFile(makeMp4({ payloadBytes: 9 * 1024 * 1024 })))
    form.set('poster', await posterFile())
    const { status, body } = await send(form)
    expect(status).toBe(413)
    expect(body.error).toMatch(/8 MB/)
  })

  it('recusa arquivo que não é vídeo (formato)', async () => {
    const form = new FormData()
    form.set('file', videoFile(Buffer.from('não sou um vídeo'.repeat(20)), 'v.mp4'))
    form.set('poster', await posterFile())
    const { status, body } = await send(form)
    expect(status).toBe(415)
    expect(body.error).toMatch(/MP4|WebM/)
    expect(storage.saveVideo).not.toHaveBeenCalled()
  })

  it('recusa pôster que não é imagem, sem gravar o vídeo', async () => {
    const form = new FormData()
    form.set('file', videoFile(makeMp4()))
    form.set('poster', new File([new Uint8Array(Buffer.from('lixo'))], 'capa.jpg'))
    const { status } = await send(form)
    expect(status).toBe(415)
    expect(storage.saveVideo).not.toHaveBeenCalled()
    expect(storage.saveImage).not.toHaveBeenCalled()
  })

  it('recusa pôster acima do limite de imagem', async () => {
    const form = new FormData()
    form.set('file', videoFile(makeMp4()))
    form.set('poster', new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'capa.jpg'))
    expect((await send(form)).status).toBe(413)
  })

  it('cota estourada devolve 507 e desfaz o pôster já gravado', async () => {
    storage.saveVideo.mockRejectedValueOnce(new UploadQuotaExceededError())
    const form = new FormData()
    form.set('file', videoFile(makeMp4()))
    form.set('poster', await posterFile())
    const { status, body } = await send(form)
    expect(status).toBe(507)
    expect(body.error).toMatch(/quota/)
    expect(storage.removeUpload).toHaveBeenCalledWith(
      expect.stringMatching(/\.webp$/),
      '6b1b5449c14141b41a69af98',
      expect.any(Number),
    )
  })

  it('sem loja na sessão não grava', async () => {
    session.tenantId = undefined
    const form = new FormData()
    form.set('file', videoFile(makeMp4()))
    form.set('poster', await posterFile())
    expect((await send(form)).status).toBe(403)
    expect(storage.saveVideo).not.toHaveBeenCalled()
  })
})
