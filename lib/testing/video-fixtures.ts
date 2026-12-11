/**
 * Vídeos sintéticos para teste: só a ESTRUTURA do contêiner (o que o validador
 * lê), sem imagem decodificável. Evita guardar binário no repositório.
 */

function box(type: string, ...parts: Buffer[]): Buffer {
  const payload = Buffer.concat(parts)
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + payload.length, 0)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, payload])
}

export interface Mp4Options {
  durationSec?: number
  timescale?: number
  version?: 0 | 1
  brand?: string
  compatibleBrand?: string
  codec?: string
  omit?: ('ftyp' | 'moov' | 'mvhd' | 'mdat')[]
  /** Bytes de enchimento no `mdat`, para controlar o tamanho do arquivo. */
  payloadBytes?: number
}

export function makeMp4({
  durationSec = 10,
  timescale = 1000,
  version = 0,
  brand = 'isom',
  compatibleBrand = 'isom',
  codec = 'avc1',
  omit = [],
  payloadBytes = 16,
}: Mp4Options = {}): Buffer {
  const duration = Math.round(durationSec * timescale)
  let mvhdBody: Buffer
  if (version === 1) {
    mvhdBody = Buffer.alloc(32 + 68)
    mvhdBody.writeUInt8(1, 0)
    mvhdBody.writeUInt32BE(timescale, 20)
    mvhdBody.writeBigUInt64BE(BigInt(duration), 24)
  } else {
    mvhdBody = Buffer.alloc(20 + 80)
    mvhdBody.writeUInt32BE(timescale, 12)
    mvhdBody.writeUInt32BE(duration, 16)
  }
  const ftyp = box('ftyp', Buffer.from(brand, 'latin1'), Buffer.alloc(4), Buffer.from(compatibleBrand, 'latin1'))
  const mvhd = box('mvhd', mvhdBody)
  const trak = box('trak', box('mdia', box('minf', box('stbl', box('stsd', Buffer.alloc(8), box(codec, Buffer.alloc(8)))))))
  const moov = box('moov', ...(omit.includes('mvhd') ? [] : [mvhd]), trak)
  const mdat = box('mdat', Buffer.alloc(payloadBytes, 1))
  return Buffer.concat([
    ...(omit.includes('ftyp') ? [] : [ftyp]),
    ...(omit.includes('moov') ? [] : [moov]),
    ...(omit.includes('mdat') ? [] : [mdat]),
  ])
}

// ── WebM (EBML) ──

function ebmlSize(n: number): Buffer {
  // 4 bytes: marcador 0x10 + 28 bits.
  const b = Buffer.alloc(4)
  b.writeUInt32BE((0x10000000 | n) >>> 0, 0)
  return b
}

function element(id: number[], body: Buffer): Buffer {
  return Buffer.concat([Buffer.from(id), ebmlSize(body.length), body])
}

export interface WebmOptions {
  durationSec?: number
  timecodeScale?: number
  withDuration?: boolean
  precision?: 4 | 8
}

export function makeWebm({
  durationSec = 10,
  timecodeScale = 1_000_000,
  withDuration = true,
  precision = 8,
}: WebmOptions = {}): Buffer {
  const scale = Buffer.alloc(4)
  scale.writeUInt32BE(timecodeScale, 0)
  const units = (durationSec * 1e9) / timecodeScale
  const dur = Buffer.alloc(precision)
  if (precision === 8) dur.writeDoubleBE(units, 0)
  else dur.writeFloatBE(units, 0)
  const info = element(
    [0x15, 0x49, 0xa9, 0x66],
    Buffer.concat([
      element([0x2a, 0xd7, 0xb1], scale),
      ...(withDuration ? [element([0x44, 0x89], dur)] : []),
    ]),
  )
  const segment = element([0x18, 0x53, 0x80, 0x67], Buffer.concat([info, element([0x1f, 0x43, 0xb6, 0x75], Buffer.alloc(8))]))
  const header = element([0x1a, 0x45, 0xdf, 0xa3], element([0x42, 0x82], Buffer.from('webm')))
  return Buffer.concat([header, segment])
}
