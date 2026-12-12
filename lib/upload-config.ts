import { isEntityId } from './entity-id'

/** Limites de entrada antes e durante a decodificação. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export const MAX_IMAGE_DIMENSION = 8_000
export const MAX_IMAGE_PIXELS = 40_000_000
export const MAX_IMAGE_FRAMES = 60

/**
 * Vídeo curto de produto (ADR-0005). A imagem Docker não tem ffmpeg, então o
 * servidor NÃO converte: aceita só arquivo já dentro dos limites, e valida
 * contêiner, duração e tamanho. A conversão é feita antes (script de
 * importação ou a pessoa, no celular/editor).
 */
export const MAX_VIDEO_BYTES = 8 * 1024 * 1024
export const MAX_VIDEO_DURATION_SEC = 30
export const MIN_VIDEO_DURATION_SEC = 0.5
export const MAX_VIDEOS_PER_PRODUCT = 3
export const VIDEO_EXTENSIONS = ['mp4', 'webm'] as const
export type VideoExtension = (typeof VIDEO_EXTENSIONS)[number]

/** Dimensão máxima do arquivo normalizado entregue à vitrine. */
export const NORMALIZED_IMAGE_DIMENSION = 2_560

/** Quota total por tenant. Pode ser reduzida/aumentada por implantação. */
const DEFAULT_UPLOAD_QUOTA_BYTES = 250 * 1024 * 1024
export const UPLOAD_QUOTA_BYTES = positiveIntegerFromEnv(
  process.env.UPLOAD_QUOTA_BYTES,
  DEFAULT_UPLOAD_QUOTA_BYTES,
)

/** Produção nunca deve persistir mídia no disco efêmero da aplicação. */
export function assertProductionUploadStorage(): void {
  if (process.env.NODE_ENV !== 'production') return
  if (!process.env.S3_BUCKET?.trim()) {
    throw new Error(
      'S3_BUCKET é obrigatório em produção; upload local não é permitido.',
    )
  }

  const baseUrl = process.env.S3_BASE_URL?.trim()
  if (!baseUrl) {
    throw new Error(
      'S3_BASE_URL (URL pública do CDN) é obrigatório em produção.',
    )
  }
  try {
    if (new URL(baseUrl).protocol !== 'https:') throw new Error('not https')
  } catch {
    throw new Error('S3_BASE_URL deve ser uma URL HTTPS válida.')
  }

  const hasAccessKey = Boolean(process.env.AWS_ACCESS_KEY_ID?.trim())
  const hasSecretKey = Boolean(process.env.AWS_SECRET_ACCESS_KEY?.trim())
  if (hasAccessKey !== hasSecretKey) {
    throw new Error(
      'AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY devem ser definidos juntos.',
    )
  }
}

/** Segmento não controlável usado no prefixo do tenant no storage. */
export function tenantUploadSegment(tenantId: string): string {
  if (!isEntityId(tenantId)) {
    throw new Error('Sessão administrativa sem tenant válido para upload.')
  }
  return tenantId.toLowerCase()
}

function positiveIntegerFromEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}
