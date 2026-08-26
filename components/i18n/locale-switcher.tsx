'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Check, ChevronDown } from 'lucide-react'
import { localePath } from '@/lib/i18n/locale-path'
import { rememberLocale } from '@/lib/i18n/remember-locale'
import type { Locale, LocaleNames } from '@/types/i18n'
import { cn } from '@/lib/utils'
import { LocaleFlag } from './locale-flag'
import { useLocale } from './locale-context'

export interface LocaleSwitcherLabels {
  /** Rótulo acessível do botão ("Idioma"). */
  language: string
  names: Record<string, LocaleNames>
}

/**
 * Troca o idioma da vitrine.
 *
 * É um select — botão que abre a lista — e não uma fileira de códigos. Com
 * dois idiomas a fileira até funcionava; com três ela já disputa espaço com a
 * busca e o carrinho no celular, e `PT EN ES` lado a lado não diz qual está
 * ativo para quem só bate o olho. O botão mostra a bandeira e o código atuais,
 * e o nome por extenso fica na lista, onde há espaço.
 *
 * NÃO é um `<select>` nativo: `<option>` só aceita texto, então a bandeira
 * teria de ser emoji — e emoji de bandeira não existe no Windows, onde cairia
 * para as duas letras do país. Ver `LocaleFlag`.
 *
 * Some quando a loja fala um idioma só — que é quase toda loja.
 */
export function LocaleSwitcher({
  labels,
  className,
}: {
  /** Textos resolvidos no SERVIDOR — ver ADR-0010. */
  labels: LocaleSwitcherLabels
  className?: string
}) {
  const { locale, store } = useLocale()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const listId = useId()

  /*
   * Fechar no clique de fora e no Escape. `pointerdown` e não `click`: o
   * clique num link fora do menu dispara a navegação antes do `click` do
   * documento, e o menu ficaria aberto por cima da página nova.
   */
  useEffect(() => {
    if (!open) return

    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        root.current?.querySelector('button')?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (store.supported.length < 2) return null

  function switchTo(next: Locale) {
    if (next === locale) {
      setOpen(false)
      return
    }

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

  const current = labels.names[locale]

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${labels.language}: ${current?.full ?? locale}`}
        onClick={() => setOpen((was) => !was)}
        className={cn(
          'flex h-11 items-center gap-1.5 rounded px-2 text-[0.6875rem] uppercase tracking-[0.15em] transition-opacity duration-300',
          'hover:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2',
        )}
      >
        <LocaleFlag locale={locale} className="h-3 w-[1.0625rem] shrink-0" />
        <span aria-hidden>{current?.short ?? locale}</span>
        <ChevronDown
          aria-hidden
          strokeWidth={1.5}
          className={cn(
            'size-3 transition-transform duration-300',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={labels.language}
          /*
           * `right-0`: o seletor é o item mais à esquerda de um grupo colado na
           * borda direita, então a lista cresce para dentro da tela. Alinhada à
           * esquerda, o nome por extenso vazaria no celular.
           */
          className="absolute right-0 top-full z-50 mt-1 min-w-[12rem] overflow-hidden rounded border border-current/15 bg-creme py-1 text-texto shadow-lg"
        >
          {store.supported.map((code) => {
            const active = code === locale
            return (
              <li key={code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  lang={code}
                  onClick={() => switchTo(code)}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs transition-colors',
                    'hover:bg-texto/5 focus-visible:bg-texto/5 focus-visible:outline-none',
                    active && 'font-semibold',
                  )}
                >
                  <LocaleFlag locale={code} className="h-3 w-[1.0625rem] shrink-0" />
                  <span className="flex-1">
                    {labels.names[code]?.full ?? code}
                  </span>
                  {active && <Check aria-hidden className="size-3.5 shrink-0" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
