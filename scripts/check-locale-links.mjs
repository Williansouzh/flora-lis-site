import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Nenhum `next/link` cru na VITRINE.
 *
 * O prefixo de idioma (`/en/produtos`) é REESCRITO no `proxy.ts`: para o Next,
 * a rota renderizada é `/produtos`. Um `<Link href="/produtos">` numa página em
 * inglês devolve o visitante ao português no primeiro clique — e nada acusa.
 * Não é erro de tipo, não é lint, não quebra teste de página. É um defeito que
 * só aparece navegando, no idioma que quase ninguém testa.
 *
 * Daí este gate. A vitrine usa `LocaleLink`; o painel e o site da plataforma
 * seguem com `next/link`, porque não são prefixados.
 */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/*
 * O que É vitrine. O painel tem idioma de conta e o site da plataforma vive no
 * domínio raiz — nenhum dos dois recebe prefixo, então `next/link` ali está
 * certo.
 */
const STOREFRONT = [
  'app/(site)',
  'components/cart',
  'components/checkout',
  'components/home',
  'components/products',
  'components/layout',
  'components/site',
]

/**
 * Arquivos onde o `next/link` cru é a resposta certa.
 *
 * `locale-link.tsx` é quem embrulha o `next/link` — não pode embrulhar a si
 * mesmo. Os demais precisam de justificativa escrita aqui; a lista existe para
 * a exceção ser uma decisão, não um esquecimento.
 */
const ALLOWED = new Set(['components/i18n/locale-link.tsx'])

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
    else if (/\.tsx$/.test(full)) out.push(full)
  }
  return out
}

for (const area of STOREFRONT) {
  for (const file of walk(join(projectRoot, area))) {
    const shown = relative(projectRoot, file)
    if (ALLOWED.has(shown)) continue

    const source = readFileSync(file, 'utf8')
    if (!/from ['"]next\/link['"]/.test(source)) continue

    /*
     * Import sem uso interno não é problema — o que quebra é um `href` de
     * caminho interno. Um `<Link>` só com href externo passaria batido aqui, e
     * tudo bem: link externo não leva a lugar nenhum da vitrine.
     */
    const hasInternalHref = /<Link[^>]*\shref=\{?['"`]\//.test(source)
    errors.push(
      hasInternalHref
        ? `${shown}: <Link> com caminho interno na vitrine. Use LocaleLink ` +
            `(@/components/i18n/locale-link) — senão o clique volta ao idioma padrão.`
        : `${shown}: importa next/link na vitrine. Use LocaleLink, ou ` +
            `acrescente o arquivo a ALLOWED com a justificativa.`,
    )
  }
}

for (const message of errors) console.error(`erro:  ${message}`)

if (errors.length) {
  console.error(
    `\n${errors.length} link(s) da vitrine ignoram o idioma da URL.`,
  )
  process.exit(1)
}

console.log('Links da vitrine preservam o idioma da URL.')
