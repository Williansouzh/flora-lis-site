import { NextResponse } from 'next/server'
import { withAdminSession } from '@/lib/api/route-helpers'
import { normalizeImageUpload, InvalidImageUploadError } from '@/lib/image-upload'
import { MAX_UPLOAD_BYTES } from '@/lib/upload-config'
import { saveImage, UploadQuotaExceededError } from '@/lib/storage'
import { tenantRepository } from '@/lib/repositories'

/**
 * Upload de imagem de produto (somente admin). Recebe o arquivo via multipart,
 * decodifica/reencoda, grava no storage isolado por tenant e devolve a URL.
 */
export const POST = withAdminSession(async ({ request, session }) => {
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
    return NextResponse.json({ error: 'Imagem muito grande (máximo 5 MB).' }, { status: 413 })
  }
  if (!session.tenantId) {
    return NextResponse.json(
      { error: 'Sessão sem loja vinculada para armazenar a imagem.' },
      { status: 403 },
    )
  }

  // Teto de armazenamento vem do plano da loja (funil de upgrade).
  const quotaBytes = await tenantRepository
    .me()
    .then((t) => t.limits.maxStorageBytes)
    .catch(() => undefined)

  try {
    const source = Buffer.from(await file.arrayBuffer())
    const normalized = await normalizeImageUpload(source)
    const url = await saveImage(normalized.buffer, session.tenantId, quotaBytes)
    return NextResponse.json(
      {
        url,
        width: normalized.width,
        height: normalized.height,
        frames: normalized.frames,
      },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof InvalidImageUploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof UploadQuotaExceededError) {
      return NextResponse.json({ error: error.message }, { status: 507 })
    }
    throw error
  }
})
