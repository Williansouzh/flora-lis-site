import 'server-only'
import {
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
import { UPLOADS_DIR } from './uploads'

const s3Bucket = process.env.S3_BUCKET
const s3Region = process.env.S3_REGION ?? process.env.AWS_REGION ?? 'us-east-1'

let s3: S3Client | null = null
if (s3Bucket) {
  s3 = new S3Client({
    region: s3Region,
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
 * A quota check and write for a tenant are serialized inside this process.
 * Object prefixes/directories keep tenants isolated and make usage auditable.
 */
export async function saveImage(
  buffer: Buffer,
  tenantId: string,
  /** Teto de armazenamento da loja (do plano). Default = quota global. */
  quotaBytes: number = UPLOAD_QUOTA_BYTES,
): Promise<string> {
  assertProductionUploadStorage()
  const tenant = tenantUploadSegment(tenantId)
  // Nunca deixa o plano relaxar abaixo de um piso operacional mínimo.
  const quota = Math.max(quotaBytes || 0, UPLOAD_QUOTA_BYTES)
  return withTenantLock(tenant, async () => {
    const usedBytes = s3 && s3Bucket
      ? await s3Usage(`uploads/${tenant}/`, quota)
      : await localUsage(path.join(UPLOADS_DIR, tenant))
    if (usedBytes + buffer.length > quota) {
      throw new UploadQuotaExceededError()
    }

    const filename = `${randomUUID()}.webp`
    if (s3 && s3Bucket) {
      const key = `uploads/${tenant}/${filename}`
      await s3.send(
        new PutObjectCommand({
          Bucket: s3Bucket,
          Key: key,
          Body: buffer,
          ContentLength: buffer.length,
          ContentType: 'image/webp',
          ContentDisposition: 'inline',
          CacheControl: 'public, max-age=31536000, immutable',
          ServerSideEncryption: 'AES256',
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
  })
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
    super('A quota de armazenamento de imagens desta loja foi atingida.')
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
      .filter((entry) => entry.isFile() && entry.name.endsWith('.webp'))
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
