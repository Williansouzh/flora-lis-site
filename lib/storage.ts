import 'server-only'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { UPLOADS_DIR } from './uploads'

const s3Bucket = process.env.S3_BUCKET
const s3Region = process.env.S3_REGION ?? process.env.AWS_REGION ?? 'us-east-1'
const s3BaseUrl = process.env.S3_BASE_URL // optional CDN/endpoint override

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
 * Saves a file to S3 (if configured) or local filesystem.
 * Returns the public URL for the uploaded file.
 */
export async function saveImage(buffer: Buffer, mimeType: string, ext: string): Promise<string> {
  const filename = `${randomUUID()}.${ext}`

  if (s3 && s3Bucket) {
    const key = `uploads/${filename}`
    await s3.send(
      new PutObjectCommand({
        Bucket: s3Bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        ACL: 'public-read',
      }),
    )
    const base = s3BaseUrl ?? `https://${s3Bucket}.s3.${s3Region}.amazonaws.com`
    return `${base}/${key}`
  }

  await mkdir(UPLOADS_DIR, { recursive: true })
  await writeFile(path.join(UPLOADS_DIR, filename), buffer)
  return `/uploads/${filename}`
}
