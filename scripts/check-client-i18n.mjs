import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Nenhum CLIENT COMPONENT público chama `useTranslations`.
 *
 * O hook arrasta ~11,7 KB gzip de runtime ICU para o bundle de quem abre a
 * página. No painel isso é aceitável — sessão autenticada, sem Core Web Vitals
 * em jogo. Na vitrine e no site de vendas, não: são as páginas que o Google
 * mede e que decidem se o visitante espera ou desiste (ADR-0010).
 *
 * A regra é a fronteira, não a pasta: um componente de SERVIDOR pode chamar o
 * hook à vontade, porque resolve antes de virar HTML. O que não pode é um
 * `'use client'`. Esses recebem o texto pronto, por prop.
 *
 * Este gate existe porque a regra é fácil de quebrar sem perceber: o hook
 * funciona nos dois lados, o TypeScript não reclama, o teste passa, e o custo
 * só aparece no orçamento de bundle — depois do build, longe da edição.
 */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** O que é público. O `/admin` fica de fora por decisão, não por esquecimento. */
const PUBLIC_AREAS = [
  'app/(site)',
  'app/(plataforma)',
  'components/cart',
  'components/checkout',
  'components/home',
  'components/i18n',
  'components/layout',
  'components/platform',
  'components/products',
  'components/site',
]

/**
 * Arquivos onde o hook num client component é aceitável.
 *
 * A prévia da tela Aparência monta a vitrine DENTRO do painel, onde o runtime
 * já foi pago e o provider existe — ver `use-site-header-labels`. Qualquer
 * outra exceção precisa de justificativa escrita aqui.
 */
const ALLOWED = new Set(['components/layout/use-site-header-labels.ts'])

const errors = []

function walk(dir) {
  const out = []
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const entry of entries) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.tsx?$/.test(full) && !/\.test\.tsx?$/.test(full)) out.push(full)
  }
  return out
}

for (const area of PUBLIC_AREAS) {
  for (const file of walk(join(projectRoot, area))) {
    const shown = relative(projectRoot, file)
    if (ALLOWED.has(shown)) continue

    const source = readFileSync(file, 'utf8')
    // `'use client'` só vale na PRIMEIRA linha — em qualquer outro lugar é texto.
    if (!/^\s*['"]use client['"]/.test(source)) continue
    if (!/=\s*useTranslations\s*\(/.test(source)) continue

    errors.push(
      `${shown}: client component chamando useTranslations. Resolva o texto ` +
        `no servidor e passe por prop — senão o runtime ICU entra no bundle ` +
        `público (ADR-0010).`,
    )
  }
}

for (const message of errors) console.error(`erro:  ${message}`)

if (errors.length) {
  console.error(
    `\n${errors.length} componente(s) de cliente resolvem texto no navegador.`,
  )
  process.exit(1)
}

console.log('Nenhum client component público resolve texto no navegador.')
