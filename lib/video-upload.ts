import {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SEC,
  MIN_VIDEO_DURATION_SEC,
  type VideoExtension,
} from './upload-config'

/**
 * Valida um vídeo enviado SEM decodificá-lo (a imagem Docker não tem ffmpeg).
 * Lê só a estrutura do contêiner — `mvhd` no MP4, `Info/Duration` no WebM —
 * para conferir tipo, duração e tamanho. O arquivo em si é gravado como veio.
 */
export class InvalidVideoUploadError extends Error {
  constructor(
    message: string,
    readonly status: 413 | 415 | 422 = 415,
  ) {
    super(message)
    this.name = 'InvalidVideoUploadError'
  }
}

export interface ValidatedVideo {
  extension: VideoExtension
  mimeType: 'video/mp4' | 'video/webm'
  durationSec: number
}

const MP4_BRANDS = new Set([
  'isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'M4V ', 'dash', 'msnv', 'MSNV',
])

export function validateVideoUpload(input: Buffer): ValidatedVideo {
  if (input.length === 0) {
    throw new InvalidVideoUploadError('O arquivo de vídeo está vazio.')
  }
  if (input.length > MAX_VIDEO_BYTES) {
    throw new InvalidVideoUploadError(
      `Vídeo muito grande (máximo ${MAX_VIDEO_BYTES / 1024 / 1024} MB). Reduza a duração ou a qualidade e envie de novo.`,
      413,
    )
  }

  let video: ValidatedVideo
  if (isMp4(input)) video = readMp4(input)
  else if (isWebm(input)) video = readWebm(input)
  else {
    throw new InvalidVideoUploadError(
      'Formato de vídeo não aceito. Envie um arquivo MP4 (H.264) ou WebM.',
    )
  }

  if (video.durationSec > MAX_VIDEO_DURATION_SEC) {
    throw new InvalidVideoUploadError(
      `O vídeo tem ${Math.ceil(video.durationSec)} segundos; o máximo é ${MAX_VIDEO_DURATION_SEC}. Corte o vídeo e envie de novo.`,
      422,
    )
  }
  if (video.durationSec < MIN_VIDEO_DURATION_SEC) {
    throw new InvalidVideoUploadError('O vídeo é curto demais para ser exibido.', 422)
  }
  return video
}

// ─────────────────────────── MP4 ───────────────────────────

function isMp4(b: Buffer): boolean {
  return b.length >= 12 && b.toString('latin1', 4, 8) === 'ftyp'
}

interface Box {
  type: string
  start: number
  payload: number
  end: number
}

/** Lista as caixas de um intervalo. Para na primeira caixa malformada. */
function boxes(b: Buffer, from: number, to: number): Box[] {
  const found: Box[] = []
  let pos = from
  while (pos + 8 <= to) {
    let size = b.readUInt32BE(pos)
    const type = b.toString('latin1', pos + 4, pos + 8)
    let header = 8
    if (size === 1) {
      if (pos + 16 > to) break
      const big = b.readBigUInt64BE(pos + 8)
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) break
      size = Number(big)
      header = 16
    } else if (size === 0) {
      size = to - pos
    }
    if (size < header || pos + size > to) break
    found.push({ type, start: pos, payload: pos + header, end: pos + size })
    pos += size
  }
  return found
}

function readMp4(b: Buffer): ValidatedVideo {
  const top = boxes(b, 0, b.length)
  const ftyp = top.find((box) => box.type === 'ftyp')
  const moov = top.find((box) => box.type === 'moov')
  if (!ftyp || !moov) {
    throw new InvalidVideoUploadError('O arquivo MP4 está incompleto ou corrompido.')
  }
  const brands = [b.toString('latin1', ftyp.payload, ftyp.payload + 4)]
  for (let p = ftyp.payload + 8; p + 4 <= ftyp.end; p += 4) {
    brands.push(b.toString('latin1', p, p + 4))
  }
  if (!brands.some((brand) => MP4_BRANDS.has(brand))) {
    throw new InvalidVideoUploadError('Formato de vídeo não aceito. Envie um arquivo MP4 (H.264) ou WebM.')
  }
  if (!top.some((box) => box.type === 'mdat')) {
    throw new InvalidVideoUploadError('O arquivo MP4 não tem imagem: está incompleto.')
  }

  const mvhd = boxes(b, moov.payload, moov.end).find((box) => box.type === 'mvhd')
  if (!mvhd) throw new InvalidVideoUploadError('Não foi possível ler a duração do vídeo.')
  const version = b.readUInt8(mvhd.payload)
  let timescale: number
  let duration: number
  if (version === 1) {
    if (mvhd.payload + 32 > mvhd.end) throw new InvalidVideoUploadError('Não foi possível ler a duração do vídeo.')
    timescale = b.readUInt32BE(mvhd.payload + 20)
    duration = Number(b.readBigUInt64BE(mvhd.payload + 24))
  } else {
    if (mvhd.payload + 20 > mvhd.end) throw new InvalidVideoUploadError('Não foi possível ler a duração do vídeo.')
    timescale = b.readUInt32BE(mvhd.payload + 12)
    duration = b.readUInt32BE(mvhd.payload + 16)
  }
  if (!timescale || !duration) {
    throw new InvalidVideoUploadError(
      'Não foi possível ler a duração do vídeo (arquivo fragmentado ou sem duração). Exporte de novo como MP4 comum.',
    )
  }

  // Só H.264 toca em todos os navegadores e celulares; HEVC/AV1 não.
  const moovBytes = b.subarray(moov.payload, moov.end)
  if (!moovBytes.includes('avc1')) {
    throw new InvalidVideoUploadError('O vídeo precisa estar em H.264 para tocar em todos os aparelhos. Converta e envie de novo.')
  }
  return {
    extension: 'mp4',
    mimeType: 'video/mp4',
    durationSec: Math.round((duration / timescale) * 100) / 100,
  }
}

// ─────────────────────────── WebM ───────────────────────────

function isWebm(b: Buffer): boolean {
  return b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3
}

interface Vint {
  value: number
  length: number
  unknown: boolean
}

/** Lê um ID (mantém o marcador) ou um tamanho (remove o marcador) EBML. */
function vint(b: Buffer, pos: number, keepMarker: boolean): Vint | null {
  if (pos >= b.length) return null
  const first = b[pos]
  let length = 1
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++
  if (length > 8 || pos + length > b.length) return null
  let value = keepMarker ? first : first & (0xff >> length)
  let allOnes = (first & (0xff >> length)) === 0xff >> length
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[pos + i]
    if (b[pos + i] !== 0xff) allOnes = false
  }
  return { value, length, unknown: !keepMarker && allOnes }
}

function readWebm(b: Buffer): ValidatedVideo {
  const SEGMENT = 0x18538067
  const INFO = 0x1549a966
  const TIMECODE_SCALE = 0x2ad7b1
  const DURATION = 0x4489

  let timecodeScale = 1_000_000
  let duration: number | null = null

  /** Percorre elementos de [from, to); desce só em Segment e Info. */
  const walk = (from: number, to: number) => {
    let pos = from
    while (pos < to) {
      const id = vint(b, pos, true)
      if (!id) return
      const size = vint(b, pos + id.length, false)
      if (!size) return
      const body = pos + id.length + size.length
      const end = size.unknown ? to : Math.min(body + size.value, to)
      if (id.value === SEGMENT || id.value === INFO) walk(body, end)
      else if (id.value === TIMECODE_SCALE && end - body <= 6) {
        let v = 0
        for (let i = body; i < end; i++) v = v * 256 + b[i]
        if (v > 0) timecodeScale = v
      } else if (id.value === DURATION) {
        if (end - body === 4) duration = b.readFloatBE(body)
        else if (end - body === 8) duration = b.readDoubleBE(body)
      }
      if (end <= pos) return
      pos = end
    }
  }
  walk(0, b.length)

  if (duration === null || !Number.isFinite(duration) || duration <= 0) {
    throw new InvalidVideoUploadError(
      'Não foi possível ler a duração do vídeo WebM. Exporte de novo ou envie em MP4.',
    )
  }
  return {
    extension: 'webm',
    mimeType: 'video/webm',
    durationSec: Math.round(((duration * timecodeScale) / 1e9) * 100) / 100,
  }
}
