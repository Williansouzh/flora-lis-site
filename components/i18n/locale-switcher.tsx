'use client'

import { usePathname } from 'next/navigation'
import { Globe } from 'lucide-react'
import { localePath } from '@/lib/i18n/locale-path'
import { rememberLocale } from '@/lib/i18n/remember-locale'
import type { Locale } from '@/types/i18n'
import { cn } from '@/lib/utils'
import { useLocale } from './locale-context'

/**
 * Troca o idioma da vitrine.
 *
 * Some quando a loja fala um idioma só — que é quase toda loja. Um seletor com
 * uma opção é ruído no header, e o header da vitrine é onde cada elemento
 * disputa espaço com o carrinho e a busca.
 */
export function LocaleSwitcher({
  labels,
  className,
}: {
  /** Nome de cada idioma, resolvido no SERVIDOR — ver ADR-0010. */
  labels: Record<Locale, string>
  className?: string
}) {
  const { locale, store } = useLocale()
  const pathname = usePathname()

  if (store.supported.length < 2) return null

  function switchTo(next: Locale) {
    if (next === locale) return

    /*
     * O cookie guarda a escolha para a PRÓXIMA visita, quando o visitante
     * chegar pela raiz sem prefixo. A URL é que manda nesta navegação — por
     * isso os dois são escritos, e não um ou outro.
     */
    rememberLocale(next)

    /*
     * Navegação DURA, e não `router.push`.
     *
     * O texto da vitrine é resolvido no servidor e desce embutido no payload
     * RSC; o router do Next guarda esse payload em cache por rota. Um push
     * traria de volta segmentos já visitados no idioma antigo, e a página
     * ficaria metade em cada língua — o tipo de defeito que só aparece na
     * segunda navegação e não reproduz num teste de unidade. O reload também
     * garante que `<html lang>` acompanhe.
     */
    location.assign(localePath(pathname, next))
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Globe aria-hidden className="size-4 text-current opacity-70" />
      {store.supported.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          onClick={() => switchTo(code)}
          aria-current={code === locale ? 'true' : undefined}
          className={cn(
            'rounded px-1.5 py-0.5 text-xs uppercase tracking-wide transition',
            'focus-visible:outline-2 focus-visible:outline-offset-2',
            code === locale
              ? 'font-semibold text-current'
              : 'text-current opacity-60 hover:opacity-100',
          )}
        >
          {labels[code] ?? code}
        </button>
      ))}
    </div>
  )
}
