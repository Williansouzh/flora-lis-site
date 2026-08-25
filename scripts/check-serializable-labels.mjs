import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Nenhum objeto de LABELS declara campo do tipo função.
 *
 * Esses objetos existem para atravessar a fronteira server→client: o servidor
 * resolve o texto e o passa como prop (ADR-0010). O React não serializa
 * função — passar uma derruba a página com "Functions cannot be passed
 * directly to Client Components".
 *
 * O que torna isso perigoso é o silêncio. O tipo fecha, o lint passa, e o
 * teste de componente passa também, porque monta o client component
 * DIRETAMENTE e nunca cruza a fronteira. Só a página real quebra — e foi
 * assim que `/cadastro` e o formulário de checkout foram para produção
 * respondendo 500.
 *
 * Quando o valor só existe depois da hidratação (a taxa da zona escolhida, o
 * cupom digitado), o campo é um TEMPLATE e quem monta interpola no cliente —
 * ver `lib/i18n/interpolate` e `lib/i18n/plural`.
 */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/*
 * Onde os contratos de label vivem. É a pasta inteira porque o nome do arquivo
 * não é regra — `checkout-labels.ts`, `signup-labels.ts`, `header-keys.ts` — e
 * uma lista fixa envelheceria no primeiro arquivo novo.
 */
const LABELS_DIR = join(projectRoot, 'lib/i18n')

/**
 * Assinatura de função num campo de interface: `nome: (args) => Tipo`.
 *
 * Só campos de OBJETO interessam. Parâmetros de função (`t: (key) => string`
 * num resolvedor) são legítimos: eles ficam no servidor e nunca viram prop.
 * Por isso a varredura entra apenas em blocos `export interface …Labels`.
 */
const FUNCTION_FIELD = /^\s*(?:readonly\s+)?(\w+)\??:\s*\(.*\)\s*=>/

const errors = []

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.tsx?$/.test(full) && !/\.test\.tsx?$/.test(full)) out.push(full)
  }
  return out
}

for (const file of walk(LABELS_DIR)) {
  const shown = relative(projectRoot, file)
  const lines = readFileSync(file, 'utf8').split('\n')

  let depth = 0
  let insideLabels = false

  for (const [index, line] of lines.entries()) {
    if (!insideLabels && /export interface \w*Labels\b/.test(line)) {
      insideLabels = true
      depth = 0
    }
    if (!insideLabels) continue

    const match = FUNCTION_FIELD.exec(line)
    if (match && depth >= 1) {
      errors.push(
        `${shown}:${index + 1} — o campo "${match[1]}" é uma função. ` +
          `Objeto de labels vira prop de client component, e função não ` +
          `serializa: guarde o TEMPLATE e interpole no cliente ` +
          `(lib/i18n/interpolate).`,
      )
    }

    depth += (line.match(/\{/g) ?? []).length
    depth -= (line.match(/\}/g) ?? []).length
    if (depth <= 0 && /\}/.test(line)) insideLabels = false
  }
}

for (const message of errors) console.error(`erro:  ${message}`)

if (errors.length) {
  console.error(
    `\n${errors.length} campo(s) de label não atravessam a fronteira ` +
      `server→client.`,
  )
  process.exit(1)
}

console.log('Objetos de label são serializáveis.')
