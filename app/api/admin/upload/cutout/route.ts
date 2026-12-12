import { NextResponse } from 'next/server'
import { withAdminSession } from '@/lib/api/route-helpers'
import {
  CutoutNoSubjectError,
  CutoutUnavailableError,
  finalizeCutout,
  isCutoutEnabled,
  requestCutout,
} from '@/lib/cutout'
import {
  InvalidImageUploadError,
  normalizeImageUpload,
} from '@/lib/image-upload'
import { MAX_UPLOAD_BYTES } from '@/lib/upload-config'
import { saveImage, UploadQuotaExceededError } from '@/lib/storage'

/**
 * Recorte de fundo da foto de um produto (somente admin).
 *
 * GET  → `{ enabled }`: a UI só mostra o botão se o serviço estiver ligado.
 * POST → recebe a foto original, valida e reduz com o mesmo pipeline do upload
 *        comum, pede o recorte ao serviço e grava o resultado como WebP com
 *        transparência no storage da loja. Devolve a URL — que entra em
 *        `images` do produto como qualquer outra foto.
 */
export const GET = withAdminSession(async () => {
  return NextResponse.json({ enabled: isCutoutEnabled() })
})

export const POST = withAdminSession(async ({ request, session }) => {
  if (!isCutoutEnabled()) {
    return NextResponse.json(
      { error: 'O recorte de fundo não está habilitado nesta instalação.' },
      { status: 501 },
    )
  }

  const declaredLength = Number(request.headers.get('content-length'))
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_UPLOAD_BYTES + 64 * 1024
  ) {
    return NextResponse.json(
      { error: 'Envio muito grande (imagem máxima de 5 MB).' },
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
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 })
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Imagem muito grande (máximo 5 MB).' },
      { status: 413 },
    )
  }
  if (!session.tenantId) {
    return NextResponse.json(
      { error: 'Sessão sem loja vinculada para armazenar a imagem.' },
      { status: 403 },
    )
  }

  try {
    const source = Buffer.from(await file.arrayBuffer())
    // Mesma validação e redução do upload comum: o serviço de recorte só recebe
    // bytes que já passaram por ela (e menores, o que acelera o modelo).
    const normalized = await normalizeImageUpload(source)
    const cutoutPng = await requestCutout(normalized.buffer)
    const cutout = await finalizeCutout(cutoutPng)
    const url = await saveImage(cutout.buffer, session.tenantId)
    return NextResponse.json(
      { url, width: cutout.width, height: cutout.height, cutout: true },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof InvalidImageUploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof CutoutNoSubjectError) {
      return NextResponse.json({ error: error.message }, { status: 422 })
    }
    if (error instanceof CutoutUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    if (error instanceof UploadQuotaExceededError) {
      return NextResponse.json({ error: error.message }, { status: 507 })
    }
    throw error
  }
})
