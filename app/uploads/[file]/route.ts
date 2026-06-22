import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { CONTENT_TYPE_BY_EXT, UPLOADS_DIR } from '@/lib/uploads'

/**
 * Serve os arquivos enviados na MESMA origem do site (`/uploads/<arquivo>`),
 * permitindo que o `next/image` os otimize sem precisar de remotePatterns.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params

  // Anti path traversal: só nome de arquivo simples.
  if (file.includes('/') || file.includes('\\') || file.includes('..')) {
    return new Response('Not found', { status: 404 })
  }

  const ext = file.split('.').pop()?.toLowerCase() ?? ''
  const contentType = CONTENT_TYPE_BY_EXT[ext]
  if (!contentType) {
    return new Response('Not found', { status: 404 })
  }

  try {
    const data = await readFile(path.join(UPLOADS_DIR, file))
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}
