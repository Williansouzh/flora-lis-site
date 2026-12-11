import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { VideoCaptureError } from '@/lib/video/capture-poster'
import type { ProductVideo } from '@/types/product'
import { ProductVideosField } from './product-videos-field'

const adminFetch = vi.hoisted(() => vi.fn())
const captureVideo = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch }))
vi.mock('@/lib/video/capture-poster', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/video/capture-poster')>()),
  captureVideo,
}))

const v = (n: number): ProductVideo => ({
  url: `/uploads/6b1b5449c14141b41a69af98/0b9f2c1e-7a4d-4f3e-9c1a-2d5b8e6f7a1${n}.mp4`,
  posterUrl: `/uploads/6b1b5449c14141b41a69af98/5d1c3a9e-2b7f-4c60-8e1d-9a4f6b2c3d1${n}.webp`,
  durationSec: 10 + n,
})

function pick(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [file] } })
}

const mp4 = (bytes = 1000) => new File([new Uint8Array(bytes)], 'v.mp4', { type: 'video/mp4' })

beforeEach(() => {
  vi.clearAllMocks()
  captureVideo.mockResolvedValue({ durationSec: 18.4, poster: new Blob(['x'], { type: 'image/jpeg' }) })
})

describe('ProductVideosField', () => {
  it('envia vídeo e capa e acrescenta o resultado à lista', async () => {
    adminFetch.mockResolvedValue({ ok: true, json: async () => ({ ...v(1), durationSec: 18.4 }) })
    const onChange = vi.fn()
    const { container } = renderWithIntl(<ProductVideosField value={[v(2)]} onChange={onChange} />)
    pick(container, mp4())
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
    expect(onChange.mock.calls[0][0]).toEqual([v(2), { ...v(1), durationSec: 18.4 }])
    const [url, init] = adminFetch.mock.calls[0]
    expect(url).toBe('/api/admin/upload/video')
    expect((init.body as FormData).get('poster')).toBeInstanceOf(Blob)
  })

  it('recusa arquivo grande demais antes de enviar', async () => {
    const { container } = renderWithIntl(<ProductVideosField value={[]} onChange={vi.fn()} />)
    pick(container, mp4(9 * 1024 * 1024))
    expect(await screen.findByRole('alert')).toHaveTextContent(/máximo 8 MB/)
    expect(adminFetch).not.toHaveBeenCalled()
  })

  it('recusa vídeo acima de 30 s com mensagem em português', async () => {
    captureVideo.mockResolvedValue({ durationSec: 45.2, poster: new Blob(['x']) })
    const { container } = renderWithIntl(<ProductVideosField value={[]} onChange={vi.fn()} />)
    pick(container, mp4())
    expect(await screen.findByRole('alert')).toHaveTextContent('O vídeo tem 46 segundos; o máximo é 30.')
    expect(adminFetch).not.toHaveBeenCalled()
  })

  it('mostra o erro do servidor', async () => {
    adminFetch.mockResolvedValue({ ok: false, json: async () => ({ error: 'A quota de armazenamento de arquivos desta loja foi atingida.' }) })
    const onChange = vi.fn()
    const { container } = renderWithIntl(<ProductVideosField value={[]} onChange={onChange} />)
    pick(container, mp4())
    expect(await screen.findByRole('alert')).toHaveTextContent(/quota/)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('mostra o erro de leitura do navegador', async () => {
    captureVideo.mockRejectedValue(new VideoCaptureError('Este navegador não consegue abrir o vídeo. Use um MP4 (H.264).'))
    const { container } = renderWithIntl(<ProductVideosField value={[]} onChange={vi.fn()} />)
    pick(container, mp4())
    expect(await screen.findByRole('alert')).toHaveTextContent(/MP4 \(H\.264\)/)
  })

  it('reordena e remove', () => {
    const onChange = vi.fn()
    renderWithIntl(<ProductVideosField value={[v(1), v(2)]} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mover vídeo 1 para a direita' }))
    expect(onChange).toHaveBeenLastCalledWith([v(2), v(1)])
    fireEvent.click(screen.getByRole('button', { name: 'Remover vídeo 2' }))
    expect(onChange).toHaveBeenLastCalledWith([v(1)])
    expect(screen.getByRole('button', { name: 'Mover vídeo 1 para a esquerda' })).toBeDisabled()
  })

  it('no limite de 3 vídeos desabilita o envio', () => {
    renderWithIntl(<ProductVideosField value={[v(1), v(2), v(3)]} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Adicionar vídeo/ })).toBeDisabled()
    expect(screen.getByText(/Limite de 3 vídeos/)).toBeInTheDocument()
  })
})
