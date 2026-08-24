'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'
import { localePath } from '@/lib/i18n/locale-path'
import { useLocale } from './locale-context'

/**
 * `next/link` que mantém o idioma da URL.
 *
 * Existe porque o prefixo é reescrito no `proxy.ts`: para o Next, a rota
 * renderizada é `/produtos`, e um `<Link href="/produtos">` numa página
 * `/en/produtos` levaria o visitante de volta ao português no primeiro clique.
 * Nada avisaria — nem tipo, nem lint, nem teste de unidade. Por isso o link da
 * vitrine é este, e não o de `next/link`.
 *
 * `href` externo ou âncora passa intacto: prefixar `https://...` ou `#secao`
 * quebraria o link.
 */
export function LocaleLink({
  href,
  ...props
}: ComponentProps<typeof Link> & { href: string }) {
  const { locale } = useLocale()
  const localized = isInternal(href) ? localePath(href, locale) : href
  return <Link href={localized} {...props} />
}

function isInternal(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//')
}
