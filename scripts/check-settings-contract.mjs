#!/usr/bin/env node
/**
 * Gate do contrato de personalização.
 *
 * Um campo de tema atravessa QUATRO camadas até chegar na loja:
 *
 *   types/settings.ts  →  allowlist do BFF  →  DTO da API  →  schema Mongoose
 *
 * Se alguma delas ficar para trás, o campo some no meio do caminho — e o
 * sintoma não é um erro claro, é "mexi na aparência e nada mudou". Pior: como
 * o ValidationPipe da API roda com `forbidNonWhitelisted`, um campo ausente do
 * DTO faz a requisição INTEIRA voltar 400, derrubando junto as cores e todo o
 * resto que ia no mesmo PUT.
 *
 * Foi exatamente o que aconteceu com `productImageRatio`, `stickyHeader`,
 * `cardHover`, `storiesLayout` e `collectionsLayout` em `SavedThemeStyleDto`:
 * existiam nas outras três camadas e salvar um tema em "Meus temas" devolvia
 * 400 em silêncio.
 *
 * Este script compara as listas por análise de texto — de propósito. Importar
 * os módulos exigiria compilar dois projetos com runtimes diferentes (Next e
 * NestJS) só para ler quatro arrays de strings.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(join(root, path), 'utf8')

/** Recorta o trecho entre dois marcadores (exclusivo no fim). */
function slice(source, start, end) {
  const from = source.indexOf(start)
  const to = source.indexOf(end, from + 1)
  if (from < 0 || to < 0) {
    throw new Error(
      `Marcador não encontrado: "${from < 0 ? start : end}". ` +
        'O arquivo mudou de forma — ajuste o script, não o contrato.',
    )
  }
  return source.slice(from, to)
}

const quoted = (block) => [...block.matchAll(/'([A-Za-z][\w]*)'/g)].map((m) => m[1])

/**
 * Propriedades declaradas numa classe/interface, em dois formatos:
 * a própria linha (interface e schema) e depois do último decorador (no DTO,
 * os campos de `SavedThemeStyle` vêm em uma linha só). O ponto-e-vírgula não
 * entra no padrão porque `types/settings.ts` não usa.
 */
function declared(block) {
  const names = new Set()
  for (const m of block.matchAll(/^\s*(\w+)\??:\s*[A-Za-z]/gm)) names.add(m[1])
  for (const m of block.matchAll(/\)\s+(\w+)\??:\s*[A-Za-z]/g)) names.add(m[1])
  return [...names]
}

const settings = read('types/settings.ts')
const bff = read('app/api/admin/settings/route.ts')
const dto = read('api/src/modules/settings/dto/update-settings.dto.ts')
const schema = read('api/src/modules/settings/schemas/settings.schema.ts')

// ——— Fontes da verdade (o app) ———
const themeFields = declared(
  slice(settings, 'export interface StoreTheme {', 'export const LAYOUT_DEFAULTS'),
)
const styleKeys = quoted(
  slice(settings, 'export const THEME_STYLE_KEYS', 'export type ThemeStyleKey'),
)

// ——— Camadas de transporte e persistência ———
const bffThemeKeys = [
  ...quoted(slice(bff, 'const THEME_KEYS', 'const THEME_IMAGE_LIST_KEYS')),
  ...quoted(slice(bff, 'const THEME_IMAGE_LIST_KEYS', 'function sanitizeTheme')),
]
const themeDto = declared(
  slice(dto, 'export class StoreThemeDto', 'export class HomeSectionDto'),
)
const savedStyleDto = declared(
  slice(dto, 'export class SavedThemeStyleDto', '\n}'),
)
const themeSchema = declared(
  slice(schema, 'export class StoreTheme {', 'const StoreThemeSchema'),
)
const savedStyleSchema = declared(
  slice(schema, 'export class SavedThemeStyle {', 'const SavedThemeStyleSchema'),
)

const checks = [
  ['StoreTheme → allowlist do BFF (THEME_KEYS)', themeFields, bffThemeKeys],
  ['StoreTheme → StoreThemeDto (API)', themeFields, themeDto],
  ['StoreTheme → schema Mongoose', themeFields, themeSchema],
  ['THEME_STYLE_KEYS → SavedThemeStyleDto (API)', styleKeys, savedStyleDto],
  ['THEME_STYLE_KEYS → SavedThemeStyle (Mongo)', styleKeys, savedStyleSchema],
]

let failed = false
for (const [label, expected, actual] of checks) {
  const missing = expected.filter((key) => !actual.includes(key))
  if (missing.length === 0) continue
  failed = true
  console.error(`✗ ${label}`)
  console.error(`  faltando: ${missing.join(', ')}`)
}

if (failed) {
  console.error(
    '\nCampo de tema ausente numa das camadas. Com `forbidNonWhitelisted` na\n' +
      'API, isso devolve 400 no PUT inteiro — o lojista salva a aparência e\n' +
      'NADA muda, cores incluídas.',
  )
  process.exit(1)
}

console.log(
  `Contrato de personalização válido: ${themeFields.length} campos de tema e ` +
    `${styleKeys.length} de estilo salvo, alinhados nas 4 camadas.`,
)
