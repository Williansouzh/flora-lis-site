#!/usr/bin/env node
/**
 * Gate de budget de bundle, medido POR PÚBLICO (gzip, como trafega na rede).
 *
 * Antes este gate somava todo `.js` de `.next/static/chunks` num número só.
 * Dois problemas apareceram na prática:
 *
 * 1. Não distinguia quem baixa o quê. 70 KB numa tela do painel — que só o
 *    lojista abre, uma vez — contavam igual a 70 KB no primeiro paint da loja,
 *    que todo visitante paga. O gate então empurrava para não melhorar o painel,
 *    sem proteger melhor a vitrine.
 * 2. Somava arquivos ÓRFÃOS. `.next/static/chunks` acumula chunks de builds
 *    anteriores, e ninguém roda `rm -rf .next` antes do gate. O total inflava
 *    build após build, o que escondeu ~40 KB de regressão real da vitrine
 *    (o valor documentado dizia 737 KB quando a medida limpa já era 779 KB).
 *
 * Agora a atribuição vem de `.next/diagnostics/route-bundle-stats.json`, que o
 * build do Next emite com o first load de cada rota. Por construção só entram
 * chunks REFERENCIADOS por alguma rota — órfão de build velho não conta mais.
 *
 * Os dois números medidos:
 *  - VITRINE: união dos chunks de todas as rotas públicas. Teto do que um
 *    visitante pode baixar navegando o site — é o que afeta Core Web Vitals.
 *  - PAINEL (extra): chunks que só as rotas /admin trazem, descontando o que
 *    já está na vitrine. É JS de sessão autenticada, com teto próprio e folgado.
 *
 * Uso: `pnpm build && node scripts/check-bundle-budget.mjs`
 */
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const chunksDir = path.join(root, '.next', 'static', 'chunks')
const statsPath = path.join(root, '.next', 'diagnostics', 'route-bundle-stats.json')
const budgetPath = path.join(root, 'bundle-budget.json')

function fail(message) {
  console.error(`\n✖ ${message}`)
  process.exit(1)
}

let budget
try {
  budget = JSON.parse(readFileSync(budgetPath, 'utf8'))
} catch {
  fail(`Não foi possível ler ${path.relative(root, budgetPath)}.`)
}

/*
 * O arquivo é um diagnóstico interno do Next: pode mudar de forma entre
 * versões. Falha ABERTAMENTE (nunca "passa" em silêncio) e diz o que checar —
 * um gate que se desliga sozinho na atualização do framework é pior que gate
 * nenhum, porque ninguém percebe que parou de medir.
 */
let routes
try {
  routes = JSON.parse(readFileSync(statsPath, 'utf8'))
} catch {
  fail(
    `Não foi possível ler ${path.relative(root, statsPath)}.\n` +
      '  Rode `pnpm build` antes deste gate. Se o build rodou e o arquivo não ' +
      'existe,\n  o Next mudou o formato de diagnóstico: ajuste este script ' +
      '(veja o cabeçalho).',
  )
}

if (!Array.isArray(routes) || routes.length === 0) {
  fail(
    `${path.relative(root, statsPath)} não tem o formato esperado ` +
      '(array de { route, firstLoadChunkPaths }). Ajuste este script.',
  )
}

for (const entry of routes) {
  if (typeof entry?.route !== 'string' || !Array.isArray(entry?.firstLoadChunkPaths)) {
    fail(
      `Entrada inesperada em ${path.relative(root, statsPath)}: ` +
        `${JSON.stringify(entry)?.slice(0, 120)}. Ajuste este script.`,
    )
  }
}

const gzipCache = new Map()
function gzipBytes(relativePath) {
  if (!gzipCache.has(relativePath)) {
    try {
      gzipCache.set(
        relativePath,
        gzipSync(readFileSync(path.join(root, relativePath))).length,
      )
    } catch {
      // Chunk listado e ausente do disco significa build parcial — não vale
      // medir por cima disso.
      fail(
        `Chunk listado no manifesto e ausente no disco: ${relativePath}. ` +
          'O build falhou ou foi interrompido — rode `pnpm build` de novo.',
      )
    }
  }
  return gzipCache.get(relativePath)
}

/** O painel vive todo sob /admin; o resto do app é vitrine pública. */
const isAdminRoute = (route) => route === '/admin' || route.startsWith('/admin/')

const publicRoutes = routes.filter((r) => !isAdminRoute(r.route))
const adminRoutes = routes.filter((r) => isAdminRoute(r.route))

const chunksOf = (list) => new Set(list.flatMap((r) => r.firstLoadChunkPaths))
const sumKb = (chunks) =>
  [...chunks].reduce((total, chunk) => total + gzipBytes(chunk), 0) / 1024

const publicChunks = chunksOf(publicRoutes)
const adminChunks = chunksOf(adminRoutes)
// Compartilhado (React, framework, design system) conta na vitrine: é lá que o
// custo é pago por quem não escolheu baixar nada.
const adminOnlyChunks = [...adminChunks].filter((c) => !publicChunks.has(c))

const storefrontKb = sumKb(publicChunks)
const adminExtraKb = sumKb(adminOnlyChunks)

/** Pior first load de uma única rota — o número que um usuário sente. */
function worstRoute(list) {
  return list
    .map((r) => ({ route: r.route, kb: sumKb(new Set(r.firstLoadChunkPaths)) }))
    .sort((a, b) => b.kb - a.kb)[0]
}

// O maior chunk continua sendo medido sobre o disco: o limite existe para que
// nenhum arquivo isolado domine o carregamento, independente de rota.
let largest = { file: '', bytes: 0 }
function walkJs(dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    fail(
      'Saída do build não encontrada em .next/static/chunks. ' +
        'Rode `pnpm build` antes deste gate.',
    )
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkJs(full)
    else if (entry.name.endsWith('.js')) {
      const relative = path.relative(root, full)
      // Só chunks vivos: órfão de build anterior não é enviado a ninguém.
      if (!publicChunks.has(relative) && !adminChunks.has(relative)) continue
      const bytes = gzipBytes(relative)
      if (bytes > largest.bytes) {
        largest = { file: path.relative(chunksDir, full), bytes }
      }
    }
  }
}
walkJs(chunksDir)

const checks = [
  {
    label: `Vitrine — união de ${publicRoutes.length} rotas públicas (gzip)`,
    actual: storefrontKb,
    budget: budget.storefrontKb,
  },
  {
    label: `Painel — JS exclusivo de ${adminRoutes.length} rotas /admin (gzip)`,
    actual: adminExtraKb,
    budget: budget.adminExtraKb,
  },
  {
    label: `Maior chunk (${largest.file})`,
    actual: largest.bytes / 1024,
    budget: budget.largestChunkKb,
  },
]

for (const check of checks) {
  if (typeof check.budget !== 'number') {
    fail(
      `bundle-budget.json não define o teto de "${check.label}". ` +
        'Veja o cabeçalho de scripts/check-bundle-budget.mjs.',
    )
  }
}

console.log(`\nBudget de bundle — ${gzipCache.size} chunks em uso\n`)
let breached = false
for (const check of checks) {
  const ok = check.actual <= check.budget
  if (!ok) breached = true
  const pct = ((check.actual / check.budget) * 100).toFixed(0)
  console.log(
    `${ok ? '✓' : '✖'} ${check.label}: ${check.actual.toFixed(1)} KB / ` +
      `${check.budget} KB (${pct}%)`,
  )
}

const worstPublic = worstRoute(publicRoutes)
const worstAdmin = worstRoute(adminRoutes)
console.log('\nPior first load de uma rota (informativo, sem teto):')
if (worstPublic) {
  console.log(`  vitrine: ${worstPublic.kb.toFixed(1)} KB — ${worstPublic.route}`)
}
if (worstAdmin) {
  console.log(`  painel:  ${worstAdmin.kb.toFixed(1)} KB — ${worstAdmin.route}`)
}

if (breached) {
  fail(
    'Budget de bundle ultrapassado. Reduza o JS enviado ou, se o aumento for ' +
      'justificado, suba o teto em bundle-budget.json no mesmo PR.',
  )
}
console.log('\n✓ Bundle dentro do budget.')
