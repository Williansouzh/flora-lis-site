import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/services/auth.service'
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '@/lib/uploads'
import { saveImage } from '@/lib/storage'

/**
 * Upload de imagem de produto (somente admin). Recebe o arquivo via multipart,
 * valida tipo/tamanho, grava no S3 (se configurado) ou no filesystem local,
 * e devolve a URL pública pronta para o campo `images` do produto.
 */
export async function POST(request: Request) {
  const session = await requireAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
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

  const ext = ALLOWED_IMAGE_TYPES[file.type]
  if (!ext) {
    return NextResponse.json(
      { error: 'Formato não suportado. Use JPG, PNG, WebP, AVIF ou GIF.' },
      { status: 415 },
    )
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Imagem muito grande (máximo 5 MB).' },
      { status: 413 },
    )
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const url = await saveImage(buffer, file.type, ext)

  return NextResponse.json({ url }, { status: 201 })
}
