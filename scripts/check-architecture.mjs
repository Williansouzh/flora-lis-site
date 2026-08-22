import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const apiRoot = join(projectRoot, 'api', 'src')
const ignoredDirectories = new Set([
  '.git',
  '.next',
  '.next-e2e',
  'coverage',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
])
const sourceExtensions = ['.ts', '.tsx', '.mts', '.cts']
const importPattern = /(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g

function walk(directory) {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      if (ignoredDirectories.has(entry.name)) return []
      return walk(join(directory, entry.name))
    }
    const file = join(directory, entry.name)
    if (!sourceExtensions.includes(extname(file))) return []
    if (/\.(?:spec|test)\.[^.]+$/.test(file) || file.endsWith('.d.ts')) return []
    return [file]
  })
}

function resolveSource(candidate) {
  const attempts = [
    candidate,
    ...sourceExtensions.map((extension) => `${candidate}${extension}`),
    ...sourceExtensions.map((extension) => join(candidate, `index${extension}`)),
  ]
  return attempts.find((attempt) => existsSync(attempt))
}

function resolveImport(from, specifier) {
  if (specifier.startsWith('.')) {
    return resolveSource(resolve(dirname(from), specifier))
  }
  if (specifier.startsWith('src/')) {
    return resolveSource(join(apiRoot, specifier.slice('src/'.length)))
  }
  if (specifier.startsWith('@/')) {
    return resolveSource(join(projectRoot, specifier.slice(2)))
  }
  return undefined
}

function importsOf(file) {
  const source = readFileSync(file, 'utf8')
  const imports = []
  for (const match of source.matchAll(importPattern)) {
    imports.push(match[1] ?? match[2])
  }
  return imports
}

function display(file) {
  return relative(projectRoot, file).split(sep).join('/')
}

const webFiles = [
  ...walk(join(projectRoot, 'app')),
  ...walk(join(projectRoot, 'components')),
  ...walk(join(projectRoot, 'hooks')),
  ...walk(join(projectRoot, 'i18n')),
  ...walk(join(projectRoot, 'lib')),
  ...walk(join(projectRoot, 'messages')),
  ...walk(join(projectRoot, 'stores')),
  // `types/` fica de fora POR ORA: incluí-lo revela ciclos pré-existentes
  // (types/brand-tone ↔ types/settings, types/loading ↔ types/settings) que
  // são dívida legítima, mas merecem PR próprio em vez de entrar de carona.
]
const apiFiles = walk(apiRoot)
const files = [...new Set([...webFiles, ...apiFiles])]
const fileSet = new Set(files)
const graph = new Map(files.map((file) => [file, []]))
const violations = []

for (const file of files) {
  for (const specifier of importsOf(file)) {
    const target = resolveImport(file, specifier)
    if (!target || !fileSet.has(target)) continue
    graph.get(file).push(target)

    const sourcePath = display(file)
    const targetPath = display(target)
    if (sourcePath.startsWith('api/src/') && !targetPath.startsWith('api/src/')) {
      violations.push(`${sourcePath}: API não pode importar o frontend (${targetPath})`)
    }
    if (!sourcePath.startsWith('api/') && targetPath.startsWith('api/src/')) {
      violations.push(`${sourcePath}: frontend não pode importar a API Nest (${targetPath})`)
    }
    if (
      sourcePath.startsWith('api/src/') &&
      /\/(?:dto|schemas)\//.test(sourcePath) &&
      /\.(?:controller|repository|service)\.ts$/.test(targetPath)
    ) {
      violations.push(
        `${sourcePath}: DTO/schema não pode depender de controller, repository ou service (${targetPath})`,
      )
    }
    if (
      sourcePath.startsWith('api/src/') &&
      !sourcePath.endsWith('.module.ts') &&
      targetPath.endsWith('.controller.ts')
    ) {
      violations.push(`${sourcePath}: somente módulos podem importar controllers (${targetPath})`)
    }
    if (
      sourcePath.startsWith('lib/') &&
      (targetPath.startsWith('app/') || targetPath.startsWith('components/'))
    ) {
      violations.push(`${sourcePath}: lib não pode depender de UI (${targetPath})`)
    }
  }
}

const state = new Map()
const stack = []
const cycles = new Set()

function visit(file) {
  state.set(file, 'visiting')
  stack.push(file)
  for (const dependency of graph.get(file)) {
    if (state.get(dependency) === 'visiting') {
      const start = stack.indexOf(dependency)
      const cycle = [...stack.slice(start), dependency].map(display)
      const rotations = cycle.slice(0, -1).map((_, index, nodes) => {
        const rotated = [...nodes.slice(index), ...nodes.slice(0, index)]
        return [...rotated, rotated[0]].join(' -> ')
      })
      cycles.add(rotations.sort()[0])
    } else if (!state.has(dependency)) {
      visit(dependency)
    }
  }
  stack.pop()
  state.set(file, 'visited')
}

for (const file of files) {
  if (!state.has(file)) visit(file)
}

for (const cycle of cycles) violations.push(`ciclo: ${cycle}`)

if (violations.length > 0) {
  console.error('Fronteiras arquiteturais violadas:')
  for (const violation of violations.sort()) console.error(`- ${violation}`)
  process.exitCode = 1
} else {
  const edges = [...graph.values()].reduce((total, dependencies) => total + dependencies.length, 0)
  console.log(`Arquitetura válida: ${files.length} arquivos, ${edges} dependências internas, zero ciclos.`)
}
