import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Gate dos catálogos de tradução.
 *
 * IMPORTANTE — o que este gate NÃO cobre: os overrides do painel do superadmin,
 * que vivem no banco. O CI não enxerga o banco, e não deveria: bloquear um
 * merge por causa de uma tradução que ainda não foi escrita confundiria dois
 * ciclos de trabalho distintos. Por isso a validação de override acontece na
 * ESCRITA (mesmas regras de ICU e de placeholders, aplicadas por request).
 *
 * Consequência: chave faltando em locale SECUNDÁRIO é aviso, nunca erro — o
 * arquivo secundário deixou de ser a fonte da verdade. Falha só no idioma
 * padrão, que é o piso de emergência e não tem fallback abaixo de si.
 */

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const messagesRoot = join(projectRoot, 'messages')
const reportOnly = process.argv.includes('--report')

const DEFAULT_LOCALE = 'pt-BR'
const BCP47 = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/

const errors = []
const warnings = []
const fail = (m) => errors.push(m)
const warn = (m) => warnings.push(m)

/* ── 7. locales válidos ──────────────────────────────────────────────── */
function localeDirs() {
  if (!existsSync(messagesRoot)) {
    fail('Diretório messages/ não existe.')
    return []
  }
  return readdirSync(messagesRoot).filter((entry) =>
    statSync(join(messagesRoot, entry)).isDirectory(),
  )
}

const locales = localeDirs()
for (const locale of locales) {
  if (!BCP47.test(locale))
    fail(`Locale "${locale}" não é um tag BCP-47 válido.`)
}
if (locales.length && !locales.includes(DEFAULT_LOCALE)) {
  fail(`Locale padrão "${DEFAULT_LOCALE}" ausente em messages/.`)
}

/* Espelho da lista do código — divergência aqui é bug silencioso. */
const declared = readFileSync(join(projectRoot, 'types/i18n.ts'), 'utf8')
const declaredLocales = [
  ...declared.matchAll(/'([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)'/g),
].map((m) => m[1])
for (const locale of locales) {
  if (!declaredLocales.includes(locale)) {
    fail(`messages/${locale}/ existe mas não está em SUPPORTED_LOCALES.`)
  }
}

/* ── 1. JSON válido + 5. chaves duplicadas ───────────────────────────── */
function jsonFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return jsonFiles(full)
    return extname(entry.name) === '.json' ? [full] : []
  })
}

function flatten(value, prefix, out, file) {
  for (const [key, entry] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      flatten(entry, path, out, file)
    } else if (typeof entry === 'string') {
      if (out.has(path)) {
        fail(`Chave duplicada "${path}" (${file} e ${out.get(path).file}).`)
      }
      out.set(path, { value: entry, file })
    } else {
      fail(`Chave "${path}" em ${file} não é string nem objeto.`)
    }
  }
}

const catalogs = new Map()
for (const locale of locales) {
  const entries = new Map()
  for (const file of jsonFiles(join(messagesRoot, locale))) {
    const shown = relative(projectRoot, file)
    let parsed
    try {
      parsed = JSON.parse(readFileSync(file, 'utf8'))
    } catch (error) {
      fail(`JSON inválido em ${shown}: ${error.message}`)
      continue
    }
    // O namespace é o caminho do arquivo: admin/orders.json → admin.orders.*
    const namespace = relative(join(messagesRoot, locale), file)
      .replace(/\.json$/, '')
      .split(/[\\/]/)
      .filter((part) => part !== 'index')
      .join('.')
    flatten(parsed, namespace, entries, shown)
  }
  catalogs.set(locale, entries)
}

/* ── 3. ICU válido + 8. sem HTML ─────────────────────────────────────── */
function icuPlaceholders(message, key, file) {
  const names = new Set()
  let depth = 0
  let current = ''
  for (let i = 0; i < message.length; i += 1) {
    const char = message[i]
    if (char === '{') {
      depth += 1
      if (depth === 1) {
        current = ''
        continue
      }
    } else if (char === '}') {
      depth -= 1
      if (depth < 0) {
        fail(`ICU inválido em ${file} → "${key}": chave "}" sem abertura.`)
        return names
      }
      if (depth === 0 && current) {
        names.add(current.split(',')[0].trim())
        current = ''
      }
      continue
    }
    if (depth === 1) current += char
  }
  if (depth !== 0)
    fail(`ICU inválido em ${file} → "${key}": chave "{" não fechada.`)
  return names
}

for (const [locale, entries] of catalogs) {
  for (const [key, { value, file }] of entries) {
    icuPlaceholders(value, key, file)
    /*
     * Tag NUA (`<b>`, `<link>`) é marcação de `t.rich`: o nome é mapeado para
     * um componente pelo chamador, nunca interpretado como HTML. O que não
     * pode entrar é HTML de verdade — tag com atributo, que só faria sentido
     * via dangerouslySetInnerHTML e traria o risco que ele carrega.
     */
    if (/<[a-zA-Z][a-zA-Z0-9-]*\s+[^>]*>/.test(value)) {
      fail(
        `HTML com atributos em ${file} → "${key}". Use t.rich() e passe o ` +
          `componente pelo chamador.`,
      )
    }
  }
}

/* ── 2b. todo catálogo alcançável pelo barrel ────────────────────────── */
/*
 * Um arquivo de catálogo que existe mas não é importado pelo `index.ts` passa
 * silenciosamente por TODAS as outras verificações — o JSON é válido, as
 * chaves têm paridade, o ICU compila — e mesmo assim `t()` devolve a chave
 * crua em produção, porque a mensagem nunca chega ao runtime. Já aconteceu
 * uma vez, e só um teste de componente pegou.
 */
for (const locale of locales) {
  const barrel = join(messagesRoot, locale, 'index.ts')
  if (!existsSync(barrel)) {
    fail(`messages/${locale}/index.ts não existe.`)
    continue
  }
  const source = readFileSync(barrel, 'utf8')
  const imported = new Set(
    [...source.matchAll(/from '\.\/(.+?)\.json'/g)].map((m) => m[1]),
  )
  // Só conta como ligado quando o identificador também aparece no objeto
  // exportado — importar sem usar deixa o catálogo igualmente inacessível.
  for (const [spec, name] of [
    ...source.matchAll(/import (\w+) from '\.\/(.+?)\.json'/g),
  ].map((m) => [m[2], m[1]])) {
    // Aceita `chave: nome` e a forma abreviada `nome,` do objeto exportado.
    const used = new RegExp(`(?::\\s*${name}\\b|^\\s*${name}\\s*,)`, 'm')
    if (!used.test(source)) {
      fail(
        `messages/${locale}/${spec}.json é importado mas não entra no objeto exportado.`,
      )
    }
  }
  for (const file of jsonFiles(join(messagesRoot, locale))) {
    const spec = relative(join(messagesRoot, locale), file)
      .replace(/\.json$/, '')
      .split(/[\\/]/)
      .join('/')
    if (!imported.has(spec)) {
      fail(
        `messages/${locale}/${spec}.json não é importado por index.ts — as chaves nunca chegam ao runtime.`,
      )
    }
  }
}

/** Quantas vezes cada tag aparece — abertura e fechamento contam separado. */
function tagCounts(message) {
  const counts = new Map()
  for (const [, name] of message.matchAll(/<(\/?[a-zA-Z][a-zA-Z0-9-]*)/g)) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return counts
}

/* ── 2. paridade + 4. placeholders + 4b. tags ────────────────────────── */
const base = catalogs.get(DEFAULT_LOCALE) ?? new Map()
const coverage = []

for (const [locale, entries] of catalogs) {
  if (locale === DEFAULT_LOCALE) continue

  const missing = [...base.keys()].filter((key) => !entries.has(key))
  const extra = [...entries.keys()].filter((key) => !base.has(key))

  // Chave a mais NO ARQUIVO é erro em qualquer locale: ou o baseline perdeu a
  // chave, ou alguém escreveu uma que o código não referencia.
  for (const key of extra) {
    fail(
      `messages/${locale}: chave "${key}" não existe no baseline ${DEFAULT_LOCALE}.`,
    )
  }

  for (const key of entries.keys()) {
    if (!base.has(key)) continue
    const a = icuPlaceholders(base.get(key).value, key, DEFAULT_LOCALE)
    const b = icuPlaceholders(entries.get(key).value, key, locale)
    const diff = [...a]
      .filter((n) => !b.has(n))
      .concat([...b].filter((n) => !a.has(n)))
    if (diff.length) {
      // Renderizaria "{name}" literal na tela do usuário.
      fail(
        `messages/${locale} → "${key}": placeholders divergem do baseline ` +
          `(${diff.join(', ')}).`,
      )
    }
  }

  /*
   * Paridade de TAGS, não só de placeholders.
   *
   * `<b>` é mapeado para um componente pelo chamador. Se a tradução perde a
   * tag, a ênfase some; se inventa uma, `t.rich` recebe um nome sem handler e a
   * mensagem inteira sai crua. Nenhuma das duas quebra o build, e o placeholder
   * pode estar perfeito nos dois lados.
   */
  for (const key of entries.keys()) {
    if (!base.has(key)) continue
    const before = tagCounts(base.get(key).value)
    const after = tagCounts(entries.get(key).value)
    const names = new Set([...before.keys(), ...after.keys()])
    const changed = [...names].filter(
      (n) => (before.get(n) ?? 0) !== (after.get(n) ?? 0),
    )
    if (changed.length) {
      fail(
        `messages/${locale} → "${key}": tags divergem do baseline ` +
          `(${changed.map((n) => `<${n}>`).join(', ')}).`,
      )
    }
  }

  const translated = base.size - missing.length
  coverage.push({ locale, translated, total: base.size, missing })
}

/* ── 10. catálogo do BACKEND ─────────────────────────────────────────── */
/*
 * `api/src/messages/` é um catálogo separado — o das mensagens que a API
 * entrega direto (e-mail, notificação) — e até aqui nenhuma verificação o
 * olhava. Foi por essa fresta que passou uma mensagem com `<b>` cujos
 * `{placeholders}` nunca eram interpolados: o formatjs lê a tag como rich
 * text, `format()` lançava, e o e-mail saía com `{store}` literal no corpo.
 *
 * As regras não são as mesmas do catálogo do frontend. Lá uma tag nua é
 * mapeada para um componente React pelo chamador, e qualquer nome serve. Aqui
 * quem formata é `translateHtml`, que conhece UMA tag: `<b>`. Qualquer outra
 * não tem handler, e a mensagem inteira volta crua.
 */
const apiMessagesRoot = join(projectRoot, 'api/src/messages')
const apiCatalogs = new Map()

if (existsSync(apiMessagesRoot)) {
  for (const locale of readdirSync(apiMessagesRoot)) {
    if (!statSync(join(apiMessagesRoot, locale)).isDirectory()) continue
    if (!locales.includes(locale)) {
      fail(
        `api/src/messages/${locale}/ não corresponde a nenhum locale de messages/.`,
      )
    }
    const entries = new Map()
    for (const file of jsonFiles(join(apiMessagesRoot, locale))) {
      const shown = relative(projectRoot, file)
      let parsed
      try {
        parsed = JSON.parse(readFileSync(file, 'utf8'))
      } catch (error) {
        fail(`JSON inválido em ${shown}: ${error.message}`)
        continue
      }
      // Sem prefixo de arquivo: catalog.ts achata o objeto e nada mais.
      flatten(parsed, '', entries, shown)
    }
    apiCatalogs.set(locale, entries)
  }

  for (const locale of locales) {
    if (!apiCatalogs.has(locale)) {
      fail(
        `api/src/messages/${locale}/ não existe — a API não tem catálogo nesse idioma.`,
      )
    }
  }

  for (const [locale, entries] of apiCatalogs) {
    for (const [key, { value, file }] of entries) {
      icuPlaceholders(value, key, file)
      // Só a tag de ABERTURA: o par fechado apontaria o mesmo problema duas vezes.
      for (const tag of value.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/g)) {
        if (tag[1] !== 'b') {
          fail(
            `Tag <${tag[1]}> em ${file} → "${key}". O catálogo da API só ` +
              `formata <b>; qualquer outra faz a mensagem sair crua.`,
          )
        }
      }
    }
  }

  const apiBase = apiCatalogs.get(DEFAULT_LOCALE) ?? new Map()
  for (const [locale, entries] of apiCatalogs) {
    if (locale === DEFAULT_LOCALE) continue
    for (const key of entries.keys()) {
      if (!apiBase.has(key)) {
        fail(
          `api/src/messages/${locale}: chave "${key}" não existe no baseline.`,
        )
        continue
      }
      const a = icuPlaceholders(apiBase.get(key).value, key, DEFAULT_LOCALE)
      const b = icuPlaceholders(entries.get(key).value, key, locale)
      const diff = [...a]
        .filter((n) => !b.has(n))
        .concat([...b].filter((n) => !a.has(n)))
      if (diff.length) {
        fail(
          `api/src/messages/${locale} → "${key}": placeholders divergem do ` +
            `baseline (${diff.join(', ')}).`,
        )
      }
    }
    const missing = [...apiBase.keys()].filter((key) => !entries.has(key))
    coverage.push({
      locale,
      translated: apiBase.size - missing.length,
      total: apiBase.size,
      missing,
      label: `api/src/messages/${locale}`,
    })
  }
}

/* ── relatório ───────────────────────────────────────────────────────── */
if (reportOnly) {
  console.log(`Baseline ${DEFAULT_LOCALE}: ${base.size} chaves\n`)
  for (const { locale, translated, total, missing, label } of coverage) {
    const pct = total ? Math.round((translated / total) * 100) : 100
    const shown = (label ?? `messages/${locale}`).padEnd(26)
    console.log(
      `${shown} ${String(pct).padStart(3)}%  ${translated}/${total} em arquivo`,
    )
    if (missing.length && missing.length <= 15) {
      for (const key of missing) console.log(`           faltando: ${key}`)
    }
  }
  console.log(
    '\nNota: cobertura EM ARQUIVO. A tradução publicada pelo painel do\n' +
      'superadmin vive no banco e não é contabilizada aqui.',
  )
} else {
  for (const { locale, missing, label } of coverage) {
    if (missing.length) {
      warn(
        `${label ?? `messages/${locale}`}: ${missing.length} chave(s) sem ` +
          `tradução em arquivo.`,
      )
    }
  }
}

for (const message of warnings) console.warn(`aviso: ${message}`)
for (const message of errors) console.error(`erro:  ${message}`)

if (errors.length) {
  console.error(`\n${errors.length} problema(s) bloqueante(s) nos catálogos.`)
  process.exit(1)
}
if (!reportOnly) {
  console.log(
    `Catálogos válidos: ${locales.length} locale(s), ${base.size} chaves no baseline` +
      (warnings.length ? `, ${warnings.length} aviso(s).` : '.'),
  )
}
