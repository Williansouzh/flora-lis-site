#!/usr/bin/env node
/**
 * Prepara a mídia da VerdeFlora para o seed (api/src/database/seed-midia-verdeflora.ts).
 * Roda na MÁQUINA DE QUEM IMPORTA (precisa de ffmpeg); não vai para produção.
 *
 *   node scripts/verdeflora/prepare-media.mjs "/home/.../verde flora " ./out/verdeflora
 *
 * - Fotos: o MESMO pipeline do upload do painel (lib/image-upload → WebP).
 * - Vídeos: ffmpeg → MP4 H.264 + AAC, 720p vertical, faststart, até 30 s; o
 *   resultado passa por lib/video-upload (a mesma validação do upload).
 * - Pôster: um quadro do vídeo, normalizado como foto.
 * - Nomes de arquivo derivados do conteúdo (SHA-256): rodar de novo gera os
 *   mesmos nomes, e o seed não duplica nada.
 * Saída: <out>/plan.json + <out>/files/<uuid>.(webp|mp4).
 */
import { createHash } from 'node:crypto'
import { spawnSync, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const [sourceDir, outDir] = process.argv.slice(2)
if (!sourceDir || !outDir) {
  console.error('Uso: node scripts/verdeflora/prepare-media.mjs <pasta-da-ana> <pasta-de-saída>')
  process.exit(2)
}

// ── compila lib/image-upload e lib/video-upload (TS) para CommonJS, em pasta temporária
const build = mkdtempSync(path.join(os.tmpdir(), 'vf-prepare-'))
execFileSync(
  path.join(root, 'node_modules/.bin/tsc'),
  [
    'lib/image-upload.ts', 'lib/video-upload.ts', 'lib/upload-config.ts',
    '--module', 'commonjs', '--target', 'es2022', '--moduleResolution', 'node10',
    '--esModuleInterop', '--skipLibCheck', '--outDir', build, '--rootDir', 'lib',
  ],
  { cwd: root, stdio: 'inherit' },
)
mkdirSync(path.join(build, 'node_modules/server-only'), { recursive: true })
writeFileSync(path.join(build, 'node_modules/server-only/index.js'), '')
const require = createRequire(path.join(root, 'package.json'))
process.env.NODE_PATH = path.join(root, 'node_modules')
const load = (name) => createRequire(path.join(build, 'x.js'))(path.join(build, name))
// `sharp` é resolvido pelo node_modules do projeto
require('module').Module._initPaths()
const { normalizeImageUpload } = load('image-upload.js')
const { validateVideoUpload } = load('video-upload.js')
const { MAX_VIDEO_BYTES } = load('upload-config.js')

const catalog = JSON.parse(readFileSync(path.join(here, 'catalog.json'), 'utf8'))
const filesDir = path.join(outDir, 'files')
const cacheDir = path.join(outDir, 'cache')
mkdirSync(filesDir, { recursive: true })
mkdirSync(cacheDir, { recursive: true })

const env = { ...process.env, LC_ALL: 'C' }
const sourceFiles = readdirSync(sourceDir).sort()

/** UUID derivado do conteúdo: mesmo arquivo → mesmo nome. */
function nameFor(buffer, extension) {
  const h = createHash('sha256').update(buffer).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}.${extension}`
}

function store(buffer, extension) {
  const name = nameFor(buffer, extension)
  const target = path.join(filesDir, name)
  if (!existsSync(target)) writeFileSync(target, buffer)
  return { name, bytes: buffer.length }
}

function ffmpeg(args) {
  const run = spawnSync('nice', ['-n', '10', 'ffmpeg', '-v', 'error', '-y', '-threads', '2', ...args], { env, encoding: 'utf8' })
  if (run.status !== 0) throw new Error(`ffmpeg falhou: ${run.stderr || run.error}`)
}

function filesOf(ts, extension) {
  const found = sourceFiles.filter((f) => f.includes(`_${ts}_`) && f.endsWith(`.${extension}`))
  if (found.length === 0) throw new Error(`Sem arquivo .${extension} para o post ${ts}`)
  return found.map((f) => path.join(sourceDir, f))
}

const planProducts = []
const usedFiles = new Map()
for (const product of catalog.products) {
  const entry = {
    slug: product.slug,
    name: product.name,
    category: product.category,
    shortDescription: product.shortDescription,
    description: product.description,
    images: [],
    videos: [],
    source: [],
  }

  if (product.kind === 'photos') {
    for (const file of filesOf(product.ts, 'jpg')) {
      const normalized = await normalizeImageUpload(readFileSync(file))
      const saved = store(normalized.buffer, 'webp')
      usedFiles.set(saved.name, saved.bytes)
      entry.images.push(saved.name)
      entry.source.push(path.basename(file))
    }
  } else {
    const [source] = filesOf(product.ts, 'mp4')
    const encoded = path.join(cacheDir, `${product.ts}.mp4`)
    if (!existsSync(encoded)) {
      const trim = product.trim ? ['-ss', String(product.trim.start), '-t', String(product.trim.dur)] : []
      ffmpeg([
        ...trim, '-i', source,
        '-vf', 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1',
        '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-preset', 'slow',
        '-crf', '27', '-maxrate', '1800k', '-bufsize', '3600k',
        '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-movflags', '+faststart', encoded,
      ])
    }
    const videoBytes = readFileSync(encoded)
    const checked = validateVideoUpload(videoBytes) // a mesma validação do upload do painel
    if (videoBytes.length > MAX_VIDEO_BYTES) throw new Error(`${product.slug}: vídeo acima do limite`)

    const posterTmp = path.join(cacheDir, `${product.ts}-poster.jpg`)
    const posterAt = product.posterAt ?? Math.min(Math.max(checked.durationSec * 0.2, 0.3), checked.durationSec / 2)
    ffmpeg(['-ss', String(posterAt), '-i', encoded, '-frames:v', '1', '-q:v', '2', posterTmp])
    const poster = store((await normalizeImageUpload(readFileSync(posterTmp))).buffer, 'webp')
    const video = store(videoBytes, 'mp4')
    usedFiles.set(poster.name, poster.bytes)
    usedFiles.set(video.name, video.bytes)
    // A capa do vídeo também é a foto do produto (`images` exige ao menos uma).
    entry.images.push(poster.name)
    entry.videos.push({ file: video.name, poster: poster.name, durationSec: checked.durationSec, bytes: video.bytes })
    entry.source.push(path.basename(source))
  }
  planProducts.push(entry)
  console.log(`✔ ${product.slug}  (${entry.images.length} foto(s), ${entry.videos.length} vídeo(s))`)
}

const files = [...usedFiles].map(([name, bytes]) => ({ name, bytes }))
const plan = {
  tenantSlug: catalog.tenantSlug,
  generatedAt: new Date().toISOString(),
  excluded: catalog.excluded,
  products: planProducts,
  files,
  totalBytes: files.reduce((sum, f) => sum + f.bytes, 0),
}
writeFileSync(path.join(outDir, 'plan.json'), JSON.stringify(plan, null, 2) + '\n')
console.log(`\n${planProducts.length} produtos, ${files.length} arquivos, ${(plan.totalBytes / 1024 / 1024).toFixed(1)} MB → ${path.join(outDir, 'plan.json')}`)
const biggest = Math.max(...files.map((f) => f.bytes))
console.log(`maior arquivo: ${(biggest / 1024 / 1024).toFixed(2)} MB; tamanho da pasta de saída: ${statSync(filesDir).size} (dir)`)
