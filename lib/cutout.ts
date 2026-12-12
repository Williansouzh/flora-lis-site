import 'server-only'
import sharp from 'sharp'
import { MAX_UPLOAD_BYTES } from './upload-config'

/**
 * Cliente do serviço de recorte de fundo (`services/cutout`).
 *
 * O serviço é opcional: sem `CUTOUT_SERVICE_URL` o recurso fica desligado e a
 * UI nem oferece o botão. Quem chama é sempre o servidor (rota do admin), nunca
 * o navegador — o serviço não tem CORS e não deve ficar exposto.
 */

/** O serviço não está configurado, caiu, demorou demais ou respondeu mal. */
export class CutoutUnavailableError extends Error {
  constructor(message = 'O recorte de fundo não está disponível agora.') {
    super(message)
    this.name = 'CutoutUnavailableError'
  }
}

/** O recorte voltou, mas não sobrou produto na foto. */
export class CutoutNoSubjectError extends Error {
  constructor() {
    super(
      'Não encontramos o produto na foto. Tente uma foto com o buquê inteiro e bem iluminado.',
    )
    this.name = 'CutoutNoSubjectError'
  }
}

/** Tempo máximo de espera. O recorte em CPU leva alguns segundos por foto. */
const REQUEST_TIMEOUT_MS = 60_000
/** Alpha médio abaixo disso (0–255) = quase tudo transparente = sem produto. */
const MIN_MEAN_ALPHA = 6

function serviceUrl(): string | null {
  const raw = process.env.CUTOUT_SERVICE_URL?.trim()
  return raw ? raw.replace(/\/+$/, '') : null
}

export function isCutoutEnabled(): boolean {
  return serviceUrl() !== null
}

/** Pede o recorte ao serviço e devolve o PNG com transparência. */
export async function requestCutout(
  image: Buffer,
  fetchImpl: typeof fetch = fetch,
): Promise<Buffer> {
  const base = serviceUrl()
  if (!base) throw new CutoutUnavailableError()

  const token = process.env.CUTOUT_SERVICE_TOKEN?.trim()
  let response: Response
  try {
    response = await fetchImpl(`${base}/cutout`, {
      method: 'POST',
      headers: {
        'content-type': 'application/octet-stream',
        ...(token ? { 'x-cutout-token': token } : {}),
      },
      body: new Uint8Array(image),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch {
    throw new CutoutUnavailableError()
  }
  if (!response.ok) throw new CutoutUnavailableError()

  const output = Buffer.from(await response.arrayBuffer())
  if (output.length === 0 || output.length > MAX_UPLOAD_BYTES * 8) {
    throw new CutoutUnavailableError()
  }
  return output
}

export interface FinalizedCutout {
  buffer: Buffer
  width: number
  height: number
}

/**
 * Pós-processa o PNG do serviço: confere que sobrou produto, corta a margem
 * transparente (o buquê ocupa a imagem toda, o que facilita posicioná-lo no
 * hero) e grava em WebP com alpha — o mesmo formato das demais fotos, então o
 * resto do pipeline de upload não muda.
 */
export async function finalizeCutout(png: Buffer): Promise<FinalizedCutout> {
  let meanAlpha: number
  try {
    const stats = await sharp(png).ensureAlpha().stats()
    meanAlpha = stats.channels[3]?.mean ?? 0
  } catch {
    throw new CutoutUnavailableError('O serviço devolveu uma imagem inválida.')
  }
  if (meanAlpha < MIN_MEAN_ALPHA) throw new CutoutNoSubjectError()

  const { data, info } = await sharp(png)
    .ensureAlpha()
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 })
    .webp({ quality: 86, alphaQuality: 95, effort: 4 })
    .toBuffer({ resolveWithObject: true })

  if (data.length > MAX_UPLOAD_BYTES) {
    throw new CutoutUnavailableError(
      'O recorte ficou maior que o limite de 5 MB.',
    )
  }
  return { buffer: data, width: info.width, height: info.height }
}
