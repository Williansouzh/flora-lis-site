import 'server-only'
import sharp from 'sharp'

/**
 * Olha uma foto de produto e responde duas perguntas que o hero "em flor" faz:
 *
 *  - **É um recorte?** (fundo transparente). Recorte flutua sobre o gradiente;
 *    foto comum precisa de moldura, senão vira um retângulo solto na tela.
 *  - **Qual a cor do buquê?** A cor vira a paleta do slide (gradiente, luz,
 *    pétalas), como no vídeo que inspirou o layout: cada buquê veste o palco.
 *
 * Tudo roda no servidor, uma vez por foto, e fica em memória por algumas horas.
 * A home NUNCA espera mais que o tempo limite por causa disto: qualquer falha
 * (CDN lento, arquivo estranho, URL que não dá para resolver) devolve "foto
 * comum, sem cor" e o slide cai na cor-base da loja.
 */
export interface ImageProbe {
  cutout: boolean
  /** Cor dominante e viva do buquê (#rrggbb), ou null se a foto é acinzentada. */
  color: string | null
}

const NONE: ImageProbe = { cutout: false, color: null }
const SIDE = 48
/** Fração mínima de pixels transparentes para chamar a foto de recorte. */
const CUTOUT_MIN_TRANSPARENT = 0.08
const TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 4000
const MAX_BYTES = 4 * 1024 * 1024
const MAX_ENTRIES = 500

const cache = new Map<string, { at: number; value: ImageProbe }>()
const inflight = new Map<string, Promise<ImageProbe>>()

/**
 * `/uploads/<loja>/<arquivo>` é a URL pública da vitrine; o objeto mora no CDN.
 * URL absoluta passa direto. Qualquer outra coisa (caminho legado, relativo
 * fora de /uploads) não é resolvida: a foto é tratada como comum.
 */
export function resolveProbeUrl(
  src: string,
  cdnBase: string | undefined = process.env.S3_BASE_URL,
): string | null {
  if (/^https:\/\//i.test(src)) return src
  const base = cdnBase?.trim()
  if (!base) return null
  const m = /^\/uploads\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(src)
  if (!m) return null
  return `${base.replace(/\/+$/, '')}/uploads/${m[1]}/${m[2]}`
}

/** Pixels RGBA (SIDE×SIDE) → recorte? + cor dominante. Pura, para testar sem rede. */
export function analyzePixels(rgba: Uint8Array, pixels: number): ImageProbe {
  let transparent = 0
  const bins = 12
  const weight = new Array<number>(bins).fill(0)
  const sum = Array.from({ length: bins }, () => [0, 0, 0])

  for (let i = 0; i < pixels; i++) {
    const r = rgba[i * 4]
    const g = rgba[i * 4 + 1]
    const b = rgba[i * 4 + 2]
    const a = rgba[i * 4 + 3]
    if (a < 128) {
      transparent++
      continue
    }
    if (a < 200) continue
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const v = max / 255
    const s = max === 0 ? 0 : (max - min) / max
    // Cinza, branco, preto e sombra não dizem a cor do buquê.
    if (s < 0.25 || v < 0.2) continue
    let h: number
    const d = max - min
    if (max === r) h = ((g - b) / d + 6) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    const bin = Math.min(bins - 1, Math.floor((h / 6) * bins))
    const w = s * v
    weight[bin] += w
    sum[bin][0] += r * w
    sum[bin][1] += g * w
    sum[bin][2] += b * w
  }

  const cutout = transparent / pixels >= CUTOUT_MIN_TRANSPARENT
  const total = weight.reduce((a, b) => a + b, 0)
  if (total < pixels * 0.02) return { cutout, color: null }

  let best = 0
  for (let i = 1; i < bins; i++) if (weight[i] > weight[best]) best = i
  // Funde a faixa vizinha: vermelho puro e vermelho-alaranjado são o mesmo buquê.
  const prev = (best + bins - 1) % bins
  const next = (best + 1) % bins
  const w = weight[best] + weight[prev] + weight[next]
  const channel = (c: number) =>
    Math.round((sum[best][c] + sum[prev][c] + sum[next][c]) / w)
  const hex = [channel(0), channel(1), channel(2)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
  return { cutout, color: `#${hex}` }
}

async function load(url: string): Promise<ImageProbe> {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) return NONE
  const length = Number(res.headers.get('content-length') ?? 0)
  if (length > MAX_BYTES) return NONE
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_BYTES) return NONE
  const { data, info } = await sharp(buf)
    .resize(SIDE, SIDE, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return analyzePixels(data, info.width * info.height)
}

export async function probeImage(src: string): Promise<ImageProbe> {
  const url = resolveProbeUrl(src)
  if (!url) return NONE

  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  const pending = inflight.get(url)
  if (pending) return pending

  const task = load(url)
    .catch(() => NONE)
    .then((value) => {
      if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string)
      // Falha não fica guardada por horas: tenta de novo na próxima visita.
      if (value !== NONE) cache.set(url, { at: Date.now(), value })
      return value
    })
    .finally(() => inflight.delete(url))
  inflight.set(url, task)
  return task
}

/** Só para teste. */
export function clearProbeCache(): void {
  cache.clear()
  inflight.clear()
}
