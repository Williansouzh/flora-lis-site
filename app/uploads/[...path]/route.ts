import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { CONTENT_TYPE_BY_EXT, UPLOADS_DIR } from '@/lib/uploads'

/**
 * Compatível com arquivos legados planos e com o layout novo
 * `/uploads/<tenant>/<uuid>.webp`.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path: parts } = await params
  if (!isSafeUploadPath(parts)) return new Response('Not found', { status: 404 })

  const filename = parts.at(-1) ?? ''
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const contentType = CONTENT_TYPE_BY_EXT[ext]
  if (!contentType) return new Response('Not found', { status: 404 })

  const cdnBaseUrl = process.env.S3_BASE_URL?.trim()
  if (cdnBaseUrl && parts.length === 2) {
    try {
      const location = new URL(
        `uploads/${parts.map(encodeURIComponent).join('/')}`,
        `${cdnBaseUrl.replace(/\/+$/, '')}/`,
      )
      return new Response(null, {
        status: 307,
        headers: {
          Location: location.toString(),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch {
      return new Response('Storage unavailable', { status: 503 })
    }
  }

  try {
    const data = await readFile(path.join(UPLOADS_DIR, ...parts))
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}

function isSafeUploadPath(parts: string[]): boolean {
  if (parts.length === 1) {
    return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/.test(parts[0])
  }
  if (parts.length !== 2) return false
  return (
    /^[a-f\d]{24}$/i.test(parts[0]) &&
    /^[a-f\d-]{36}\.webp$/i.test(parts[1])
  )
}
