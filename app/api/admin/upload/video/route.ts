import { NextResponse } from 'next/server'
import { withAdminSession } from '@/lib/api/route-helpers'
import { InvalidImageUploadError, normalizeImageUpload } from '@/lib/image-upload'
import { MAX_UPLOAD_BYTES, MAX_VIDEO_BYTES } from '@/lib/upload-config'
import { removeUpload, saveImage, saveVideo, UploadQuotaExceededError } from '@/lib/storage'
import { InvalidVideoUploadError, validateVideoUpload } from '@/lib/video-upload'

/**
 * Upload de vídeo curto de produto (somente admin). Recebe o vídeo (`file`) e o
 * pôster (`poster`, imagem) no mesmo multipart. O servidor não converte vídeo
 * (a imagem Docker não tem ffmpeg): confere contêiner, duração e tamanho e
 * grava como veio. O pôster passa pela MESMA normalização das fotos. Os dois
 * contam na cota de armazenamento da loja.
 */
export const POST = withAdminSession(async ({ request, session }) => {
  const declaredLength = Number(request.headers.get('content-length'))
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_VIDEO_BYTES + MAX_UPLOAD_BYTES + 128 * 1024
  ) {
    return NextResponse.json(
      { error: 'Envio muito grande (vídeo de até 8 MB e pôster de até 5 MB).' },
      { status: 413 },
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Envio inválido.' }, { status: 400 })
  }

  const file = form.get('file')
  const poster = form.get('poster')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Nenhum vídeo enviado.' }, { status: 400 })
  }
  if (!(poster instanceof File)) {
    return NextResponse.json({ error: 'Falta a imagem de capa (pôster) do vídeo.' }, { status: 400 })
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return NextResponse.json(
      { error: 'Vídeo muito grande (máximo 8 MB). Reduza a duração ou a qualidade e envie de novo.' },
      { status: 413 },
    )
  }
  if (poster.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Imagem de capa muito grande (máximo 5 MB).' }, { status: 413 })
  }
  if (!session.tenantId) {
    return NextResponse.json(
      { error: 'Sessão sem loja vinculada para armazenar o vídeo.' },
      { status: 403 },
    )
  }

  const tenantId = session.tenantId
  try {
    // Valida TUDO antes de gravar qualquer coisa: nada fica órfão por arquivo ruim.
    const videoBytes = Buffer.from(await file.arrayBuffer())
    const video = validateVideoUpload(videoBytes)
    const normalizedPoster = await normalizeImageUpload(
      Buffer.from(await poster.arrayBuffer()),
    )

    const posterUrl = await saveImage(normalizedPoster.buffer, tenantId)
    let url: string
    try {
      url = await saveVideo(videoBytes, tenantId, video)
    } catch (error) {
      await removeUpload(posterUrl, tenantId, normalizedPoster.buffer.length)
      throw error
    }
    return NextResponse.json(
      { url, posterUrl, durationSec: video.durationSec, bytes: videoBytes.length },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof InvalidVideoUploadError || error instanceof InvalidImageUploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof UploadQuotaExceededError) {
      return NextResponse.json({ error: error.message }, { status: 507 })
    }
    throw error
  }
})
