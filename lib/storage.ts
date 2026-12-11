import 'server-only'
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import {
  assertProductionUploadStorage,
  tenantUploadSegment,
  UPLOAD_QUOTA_BYTES,
} from './upload-config'
import { ENTITY_ID_SOURCE } from './entity-id'
import { UPLOADS_DIR } from './uploads'
import { storageRepository } from './repositories/storage.repository.api'
import type { ValidatedVideo } from './video-upload'

const s3Bucket = process.env.S3_BUCKET
const s3Region = process.env.S3_REGION ?? process.env.AWS_REGION ?? 'us-east-1'
// Storage compatível com S3 fora da AWS (ex.: Cloudflare R2). Vazio = AWS.
const s3Endpoint = process.env.S3_ENDPOINT?.trim() || undefined

let s3: S3Client | null = null
if (s3Bucket) {
  s3 = new S3Client({
    region: s3Region,
    ...(s3Endpoint ? { endpoint: s3Endpoint } : {}),
    ...(process.env.AWS_ACCESS_KEY_ID
      ? {
          credentials: {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
          },
        }
      : {}),
  })
}

/**
 * A quota reservation and write for a tenant are serialized inside this process.
 * Object prefixes/directories keep tenants isolated and make usage auditable.
 *
 * A quota é reservada num contador atômico na API (O(1) por upload), em vez de
 * listar todos os objetos do tenant a cada envio. O teto vem do plano da loja,
 * resolvido no servidor. Se a escrita falhar depois da reserva, os bytes são
 * devolvidos ao contador.
 */
export async function saveImage(
  buffer: Buffer,
  tenantId: string,
): Promise<string> {
  return saveUpload(buffer, tenantId, { extension: 'webp', contentType: 'image/webp' })
}

/**
 * Grava um vídeo já validado (`validateVideoUpload`) no mesmo prefixo e na
 * mesma cota das imagens: `uploads/<loja>/<uuid>.mp4|webm`.
 */
export async function saveVideo(
  buffer: Buffer,
  tenantId: string,
  video: Pick<ValidatedVideo, 'extension' | 'mimeType'>,
): Promise<string> {
  return saveUpload(buffer, tenantId, {
    extension: video.extension,
    contentType: video.mimeType,
  })
}

/**
 * Remove um arquivo de upload da loja e devolve os bytes à cota. Usado para
 * desfazer o pôster quando o vídeo que o acompanha falha ao gravar. Aceita só
 * o caminho que `saveUpload` devolve para ESTA loja.
 */
export async function removeUpload(
  url: string,
  tenantId: string,
  bytes: number,
): Promise<void> {
  const tenant = tenantUploadSegment(tenantId)
  const match = new RegExp(
    `^/uploads/(${ENTITY_ID_SOURCE})/([a-f\\d-]{36}\\.(?:webp|mp4|webm))$`,
    'i',
  ).exec(url)
  if (!match || match[1].toLowerCase() !== tenant) return
  try {
    if (s3 && s3Bucket) {
      await s3.send(
        new DeleteObjectCommand({ Bucket: s3Bucket, Key: `uploads/${tenant}/${match[2]}` }),
      )
    } else {
      await rm(path.join(UPLOADS_DIR, tenant, match[2]), { force: true })
    }
    await storageRepository.release(bytes)
  } catch {
    // Limpeza best-effort: o objeto órfão só ocupa cota até a próxima conferência.
  }
}

async function saveUpload(
  buffer: Buffer,
  tenantId: string,
  { extension, contentType }: { extension: string; contentType: string },
): Promise<string> {
  assertProductionUploadStorage()
  const tenant = tenantUploadSegment(tenantId)
  return withTenantLock(tenant, async () => {
    await reserveQuota(tenant, buffer.length)
    try {
      const filename = `${randomUUID()}.${extension}`
      if (s3 && s3Bucket) {
        const key = `uploads/${tenant}/${filename}`
        await s3.send(
          new PutObjectCommand({
            Bucket: s3Bucket,
            Key: key,
            Body: buffer,
            ContentLength: buffer.length,
            ContentType: contentType,
            ContentDisposition: 'inline',
            CacheControl: 'public, max-age=31536000, immutable',
            // O R2 cifra tudo em repouso e não aceita o header SSE da AWS.
            ...(s3Endpoint ? {} : { ServerSideEncryption: 'AES256' as const }),
            Metadata: { tenant },
          }),
        )
        // A URL persistida permanece same-origin. A rota /uploads valida o path
        // e redireciona ao CDN, sem liberar hosts arbitrários no next/image.
        return `/uploads/${tenant}/${filename}`
      }

      const tenantDirectory = path.join(UPLOADS_DIR, tenant)
      await mkdir(tenantDirectory, { recursive: true })
      await writeFile(path.join(tenantDirectory, filename), buffer, { flag: 'wx' })
      return `/uploads/${tenant}/${filename}`
    } catch (err) {
      // A reserva já contou os bytes; a escrita falhou — devolve para não
      // "vazar" quota. Best-effort: o teto do plano tolera pequena imprecisão.
      await storageRepository.release(buffer.length).catch(() => {})
      throw err
    }
  })
}

/**
 * Reserva `bytes` no contador da API. Na primeira vez que a loja precisa do
 * contador (`needs-init`), mede o uso real UMA vez (o scan caro que antes rodava
 * a cada upload) e reenvia como semente.
 */
async function reserveQuota(tenant: string, bytes: number): Promise<void> {
  const first = await storageRepository.reserve(bytes)
  if (first.status === 'ok') return
  if (first.status === 'exceeded') throw new UploadQuotaExceededError()

  const usedBytes =
    s3 && s3Bucket
      ? await s3Usage(`uploads/${tenant}/`, Number.MAX_SAFE_INTEGER)
      : await localUsage(path.join(UPLOADS_DIR, tenant))
  const seeded = await storageRepository.reserve(bytes, usedBytes)
  if (seeded.status !== 'ok') throw new UploadQuotaExceededError()
}

/**
 * Remove TODAS as imagens de uma loja (cascata de exclusão de tenant). Espelha
 * o prefixo `uploads/<tenant>/` usado por `saveImage`. Idempotente: prefixo
 * vazio ou diretório inexistente é sucesso. Chamada pela rota de plataforma
 * DEPOIS de a API confirmar a cascata no banco.
 */
export async function deleteTenantUploads(tenantId: string): Promise<void> {
  const tenant = tenantUploadSegment(tenantId)
  if (s3 && s3Bucket) {
    await deleteS3Prefix(`uploads/${tenant}/`)
    return
  }
  await rm(path.join(UPLOADS_DIR, tenant), { recursive: true, force: true })
}

/** Apaga todos os objetos sob um prefixo, em lotes de até 1000 (limite da API). */
async function deleteS3Prefix(prefix: string): Promise<void> {
  if (!s3 || !s3Bucket) return
  let continuationToken: string | undefined
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: s3Bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    )
    const objects = (page.Contents ?? [])
      .map((object) => object.Key)
      .filter((key): key is string => Boolean(key))
    if (objects.length > 0) {
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: s3Bucket,
          Delete: { Objects: objects.map((Key) => ({ Key })), Quiet: true },
        }),
      )
    }
    continuationToken = page.IsTruncated
      ? page.NextContinuationToken
      : undefined
  } while (continuationToken)
}

export class UploadQuotaExceededError extends Error {
  constructor() {
    super('A quota de armazenamento de arquivos desta loja foi atingida.')
    this.name = 'UploadQuotaExceededError'
  }
}

const tenantLocks = new Map<string, Promise<void>>()

async function withTenantLock<T>(
  tenant: string,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = tenantLocks.get(tenant) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((resolve) => {
    release = resolve
  })
  const queued = previous.then(() => current)
  tenantLocks.set(tenant, queued)
  await previous
  try {
    return await operation()
  } finally {
    release()
    if (tenantLocks.get(tenant) === queued) tenantLocks.delete(tenant)
  }
}

async function localUsage(directory: string): Promise<number> {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0
    throw error
  }
  const sizes = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && /\.(webp|mp4|webm)$/.test(entry.name))
      .map(async (entry) => (await stat(path.join(directory, entry.name))).size),
  )
  return sizes.reduce((total, size) => total + size, 0)
}

async function s3Usage(
  prefix: string,
  cap: number = UPLOAD_QUOTA_BYTES,
): Promise<number> {
  if (!s3 || !s3Bucket) return 0
  let continuationToken: string | undefined
  let total = 0
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: s3Bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    )
    total += (page.Contents ?? []).reduce(
      (sum, object) => sum + (object.Size ?? 0),
      0,
    )
    // Uma vez acima do teto da loja, já dá para rejeitar — não precisa somar o resto.
    if (total >= cap) return total
    continuationToken = page.IsTruncated
      ? page.NextContinuationToken
      : undefined
  } while (continuationToken)
  return total
}
