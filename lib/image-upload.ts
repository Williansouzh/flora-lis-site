import 'server-only'
// sharp 0.35.0 publica `lib/index.d.ts`, mas omite a condição `types` do
// `exports`; o runtime é tipado localmente até o pacote corrigir o manifesto.
// @ts-expect-error tipos inacessíveis por moduleResolution=bundler
import sharp from 'sharp'
import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_FRAMES,
  MAX_IMAGE_PIXELS,
  MAX_UPLOAD_BYTES,
  NORMALIZED_IMAGE_DIMENSION,
} from './upload-config'

const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'heif'])

interface ImageMetadata {
  format: string
  width: number
  height: number
  autoOrient?: { width: number; height: number }
  pages?: number
  pageHeight?: number
  loop?: number
  delay?: number[]
  compression?: 'av1' | 'hevc'
}

export class InvalidImageUploadError extends Error {
  constructor(
    message: string,
    readonly status: 413 | 415 = 415,
  ) {
    super(message)
    this.name = 'InvalidImageUploadError'
  }
}

export interface NormalizedImage {
  buffer: Buffer
  width: number
  height: number
  frames: number
  mimeType: 'image/webp'
  extension: 'webp'
}

/**
 * Decodifica bytes não confiáveis e cria um arquivo novo. O output não leva
 * EXIF/XMP/ICC do usuário, nome original, payload anexado ou MIME declarado.
 */
export async function normalizeImageUpload(
  input: Buffer,
): Promise<NormalizedImage> {
  let metadata: ImageMetadata
  try {
    metadata = (await sharp(input, {
      animated: true,
      failOn: 'warning',
      limitInputPixels: MAX_IMAGE_PIXELS,
      limitInputChannels: 4,
    }).metadata()) as ImageMetadata
  } catch {
    throw new InvalidImageUploadError(
      'O arquivo não contém uma imagem válida ou segura.',
    )
  }

  const formatAccepted =
    ACCEPTED_FORMATS.has(metadata.format) &&
    (metadata.format !== 'heif' || metadata.compression === 'av1')
  if (!formatAccepted) {
    throw new InvalidImageUploadError(
      'Formato real não suportado. Use JPG, PNG, WebP, AVIF ou GIF.',
    )
  }

  const width = metadata.autoOrient?.width ?? metadata.width
  const frameHeight =
    metadata.pages && metadata.pages > 1
      ? metadata.pageHeight ?? metadata.height / metadata.pages
      : metadata.autoOrient?.height ?? metadata.height
  const frames = metadata.pages ?? 1

  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(frameHeight) ||
    width < 1 ||
    frameHeight < 1
  ) {
    throw new InvalidImageUploadError('A imagem possui dimensões inválidas.')
  }
  if (width > MAX_IMAGE_DIMENSION || frameHeight > MAX_IMAGE_DIMENSION) {
    throw new InvalidImageUploadError(
      `A imagem excede ${MAX_IMAGE_DIMENSION} × ${MAX_IMAGE_DIMENSION} pixels.`,
      413,
    )
  }
  if (frames > MAX_IMAGE_FRAMES) {
    throw new InvalidImageUploadError(
      `A animação excede o limite de ${MAX_IMAGE_FRAMES} quadros.`,
      413,
    )
  }
  if (width * frameHeight * frames > MAX_IMAGE_PIXELS) {
    throw new InvalidImageUploadError(
      'A imagem excede o limite total de pixels decodificados.',
      413,
    )
  }

  try {
    const { data, info } = await sharp(input, {
      animated: frames > 1,
      pages: frames > 1 ? -1 : 1,
      failOn: 'warning',
      limitInputPixels: MAX_IMAGE_PIXELS,
      limitInputChannels: 4,
    })
      .rotate()
      .resize({
        width: NORMALIZED_IMAGE_DIMENSION,
        height: NORMALIZED_IMAGE_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({
        quality: 82,
        alphaQuality: 90,
        effort: 4,
        loop: metadata.loop,
        delay: metadata.delay,
      })
      .toBuffer({ resolveWithObject: true })

    if (data.length > MAX_UPLOAD_BYTES) {
      throw new InvalidImageUploadError(
        'A imagem normalizada ainda excede o limite de 5 MB.',
        413,
      )
    }

    return {
      buffer: data,
      width: info.width,
      height: frames > 1 ? Math.round(info.height / frames) : info.height,
      frames,
      mimeType: 'image/webp',
      extension: 'webp',
    }
  } catch (error) {
    if (error instanceof InvalidImageUploadError) throw error
    throw new InvalidImageUploadError(
      'Não foi possível decodificar a imagem com segurança.',
    )
  }
}
