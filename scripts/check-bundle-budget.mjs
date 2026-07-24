#!/usr/bin/env node
/**
 * Gate de budget de bundle. Mede o JS cliente emitido pelo build do Next
 * (gzip, como trafega na rede) e falha se ultrapassar os tetos de
 * `bundle-budget.json`.
 *
 * Determinístico: soma o tamanho gzipado dos arquivos `.js` em
 * `.next/static/chunks` — não depende de parsear o stdout do build nem de
 * nomes de manifest internos que mudam entre versões do Next.
 *
 * Uso: `pnpm build && node scripts/check-bundle-budget.mjs`
 */
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const chunksDir = path.join(root, '.next', 'static', 'chunks')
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

function walkJs(dir) {
  let out = []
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
    if (entry.isDirectory()) out = out.concat(walkJs(full))
    else if (entry.name.endsWith('.js')) out.push(full)
  }
  return out
}

const files = walkJs(chunksDir)
let totalBytes = 0
let largest = { file: '', bytes: 0 }
for (const file of files) {
  const gzipped = gzipSync(readFileSync(file)).length
  totalBytes += gzipped
  if (gzipped > largest.bytes) {
    largest = { file: path.relative(chunksDir, file), bytes: gzipped }
  }
}

const kb = (bytes) => bytes / 1024
const totalKb = kb(totalBytes)
const largestKb = kb(largest.bytes)

const checks = [
  {
    label: 'Total JS cliente (gzip)',
    actual: totalKb,
    budget: budget.totalClientJsKb,
  },
  {
    label: `Maior chunk (${largest.file})`,
    actual: largestKb,
    budget: budget.largestChunkKb,
  },
]

console.log(`\nBudget de bundle — ${files.length} arquivos JS\n`)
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

if (breached) {
  fail(
    'Budget de bundle ultrapassado. Reduza o JS enviado ou, se o aumento for ' +
      'justificado, suba o teto em bundle-budget.json no mesmo PR.',
  )
}
console.log('\n✓ Bundle dentro do budget.')
