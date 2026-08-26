import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Todo `useTranslations` de client component tem as mensagens dele no provider.
 *
 * O next-intl não lança quando o namespace não chegou ao cliente: ele renderiza
 * a CHAVE CRUA. A página responde 200, o typecheck passa, o teste de componente
 * passa (ele monta o componente com o provider de teste, que tem tudo), e o
 * lojista lê `admin.platform.title` no lugar do título. Foi o que aconteceu com
 * o painel inteiro: 28 telas com texto cru porque o recorte do provider de
 * `(dashboard)` cobria cinco namespaces e as telas usavam trinta.
 *
 * O que este gate faz é o que nenhum teste unitário faz — atravessa o grafo de
 * imports a partir de cada `page.tsx`, marca onde começa o cliente ('use
 * client') e compara os namespaces usados dali para baixo com o que o provider
 * mais próximo entrega.
 *
 * ## A regra que não é óbvia
 *
 * Provider aninhado SUBSTITUI, não soma. Por isso "o provider" de uma página é
 * o mais PROFUNDO da cadeia de layouts, e a lista dele precisa ser absoluta.
 */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(projectRoot, 'app')

/** Namespaces que `AdminMessages` acrescenta sozinho — manter em sincronia. */
const ADMIN_MESSAGES_BASE = ['common', 'errors', 'validation']

const cache = new Map()
function read(file) {
  if (!cache.has(file)) cache.set(file, readFileSync(file, 'utf8'))
  return cache.get(file)
}

function resolveImport(spec, fromFile) {
  let base
  if (spec.startsWith('@/')) base = join(projectRoot, spec.slice(2))
  else if (spec.startsWith('.')) base = resolve(dirname(fromFile), spec)
  else return null // pacote do node_modules: não é nosso código
  for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts', '']) {
    const candidate = base + ext
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

const isClient = (file) => /^\s*['"]use client['"]/.test(read(file))

function importsOf(file) {
  const found = []
  const pattern = /(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g
  let match
  while ((match = pattern.exec(read(file)))) {
    const resolved = resolveImport(match[1], file)
    if (resolved) found.push(resolved)
  }
  return found
}

function namespacesIn(file) {
  const found = new Set()
  const pattern = /useTranslations\(\s*['"`]([^'"`]+)['"`]\s*\)/g
  let match
  while ((match = pattern.exec(read(file)))) found.add(match[1])
  return found
}

/**
 * Namespaces que precisam estar NO PROVIDER para esta entrada.
 *
 * A travessia carrega um bit: uma vez dentro do cliente, tudo o que aquele
 * arquivo importa também é cliente — é assim que o Next monta o bundle, e é o
 * que faz um `useTranslations` num componente três importações abaixo contar
 * tanto quanto um na própria página.
 */
function clientNamespaces(entry) {
  const found = new Set()
  const seen = new Set()
  const stack = [[entry, isClient(entry)]]

  while (stack.length) {
    const [file, inherited] = stack.pop()
    const client = inherited || isClient(file)
    const key = `${file}#${client ? 'c' : 's'}`
    if (seen.has(key)) continue
    seen.add(key)

    if (client) for (const namespace of namespacesIn(file)) found.add(namespace)
    for (const dependency of importsOf(file)) stack.push([dependency, client])
  }
  return found
}

/** O que este layout entrega ao cliente, ou `null` se ele não é provider. */
function providedBy(file) {
  const source = read(file)

  const adminMessages = /<AdminMessages[^>]*namespaces=\{\[([^\]]*)\]/s.exec(
    source,
  )
  if (adminMessages) {
    return [
      ...ADMIN_MESSAGES_BASE,
      ...[...adminMessages[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]),
    ]
  }

  if (!source.includes('NextIntlClientProvider')) return null

  const picked = /pickMessages\([^,]+,\s*\[([^\]]*)\]/s.exec(source)
  // Provider sem recorte manda o catálogo inteiro: cobre tudo, e o budget de
  // bundle é que reclama — não este gate.
  if (!picked) return ['__ALL__']
  return [...picked[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1])
}

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

/** Layouts que envolvem esta página, do mais externo ao mais interno. */
function layoutChain(page) {
  const chain = []
  let dir = dirname(page)
  while (dir.startsWith(appDir)) {
    const layout = join(dir, 'layout.tsx')
    if (existsSync(layout)) chain.unshift(layout)
    if (dir === appDir) break
    dir = dirname(dir)
  }
  return chain
}

/** `admin.orders` cobre `admin.orders.details`; o contrário não vale. */
const covers = (provided, namespace) =>
  provided.some(
    (entry) =>
      entry === '__ALL__' ||
      namespace === entry ||
      namespace.startsWith(`${entry}.`),
  )

const problems = []

for (const page of walk(appDir).filter((f) => /\/page\.tsx$/.test(f))) {
  const needed = [...clientNamespaces(page)]
  // Página sem client component com texto não precisa de provider nenhum.
  if (!needed.length) continue

  // O provider EFETIVO é o mais profundo: o de dentro substitui o de fora.
  let provided = null
  for (const layout of layoutChain(page)) {
    const declared = providedBy(layout)
    if (declared) provided = declared
  }

  const missing = provided
    ? needed.filter((namespace) => !covers(provided, namespace))
    : needed

  if (missing.length) {
    problems.push({
      page: relative(projectRoot, page),
      missing: missing.sort(),
      hasProvider: provided !== null,
    })
  }
}

for (const problem of problems) {
  console.error(
    `erro:  ${problem.page} — ${
      problem.hasProvider
        ? `o provider não entrega ${problem.missing.join(', ')}`
        : `nenhum provider acima; faltam ${problem.missing.join(', ')}`
    }.`,
  )
}

if (problems.length) {
  console.error(
    `\n${problems.length} página(s) renderizariam a chave crua no lugar do ` +
      `texto. Acrescente os namespaces ao \`layout.tsx\` da tela ` +
      `(<AdminMessages namespaces={[…]}>) — a lista é absoluta, porque um ` +
      `provider aninhado substitui o de fora em vez de somar.`,
  )
  process.exit(1)
}

console.log('Todo namespace usado no cliente chega ao provider.')
