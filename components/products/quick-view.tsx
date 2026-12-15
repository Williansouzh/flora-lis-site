'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PurchaseLabels } from '@/lib/i18n/purchase-labels'
import { LocaleLink } from '@/components/i18n/locale-link'
import { createPortal } from 'react-dom'
import { ArrowRight, Eye, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import type { Product } from '@/types/product'
import { SmartImage } from '@/components/ui/smart-image'
import { ProductPurchase } from './product-purchase'

type DialogState = 'closed' | 'open' | 'closing'

const EXIT_MS = 250

/** Elementos que recebem foco — usado para prender o Tab dentro do diálogo. */
const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Visualização rápida do produto.
 *
 * Encurta o caminho até o carrinho: escolher variação e quantidade sem sair do
 * grid nem perder a posição de scroll. NÃO substitui a página do produto — o
 * título do card continua sendo um link de verdade, porque é o que dá URL
 * compartilhável, indexação e botão "voltar" funcionando.
 *
 * Todos os dados já vieram na listagem, então abrir é instantâneo: nenhuma
 * requisição de rede acontece aqui.
 */
export function QuickView({
  product,
  categoryLabel,
  labels,
  stockLabel,
}: {
  product: Product
  /** Resolvido no servidor pelo card — ver `lib/i18n/server-labels`. */
  categoryLabel: string
  /** Idem: este é um client component e não pode chamar `useTranslations`. */
  labels: PurchaseLabels
  /** "N em estoque" deste produto, resolvido pelo card. */
  stockLabel: string
}) {
  const [state, setState] = useState<DialogState>('closed')
  const [activeImage, setActiveImage] = useState(0)
  const panelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const open = state !== 'closed'

  const close = useCallback(() => {
    const instant =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (instant) {
      setState('closed')
      return
    }
    setState('closing')
    exitTimer.current = setTimeout(() => setState('closed'), EXIT_MS)
  }, [])

  useEffect(() => {
    return () => {
      if (exitTimer.current) clearTimeout(exitTimer.current)
    }
  }, [])

  // Devolve o foco ao gatilho quando fecha: sem isso o teclado volta para o
  // topo do documento e a pessoa perde o lugar na grade.
  useEffect(() => {
    if (state === 'closed') triggerRef.current?.focus({ preventScroll: true })
  }, [state])

  useEffect(() => {
    if (!open) return

    /*
     * Trava do scroll com compensação da barra: só `overflow: hidden` faz a
     * página inteira saltar horizontalmente ao abrir o diálogo.
     */
    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    const { overflow, paddingRight } = document.body.style
    document.body.style.overflow = 'hidden'
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`

    // Foco inicial dentro do painel.
    const focusFirst = requestAnimationFrame(() => {
      const target = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)
      target?.focus({ preventScroll: true })
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key !== 'Tab') return

      // Prende o Tab: sem isto o foco escapa para a página atrás do overlay,
      // que continua clicável para leitores de tela e navegação por teclado.
      const items = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE)
      if (!items?.length) return
      const first = items[0]
      const last = items[items.length - 1]

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      cancelAnimationFrame(focusFirst)
      document.body.style.overflow = overflow
      document.body.style.paddingRight = paddingRight
    }
  }, [open, close])

  const images = product.images.length ? product.images : ['/placeholder.svg']
  const price = product.discountPrice ?? product.price
  const hasDiscount = product.discountPrice != null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setActiveImage(0)
          setState('open')
        }}
        aria-haspopup="dialog"
        aria-label={`Visualização rápida de ${product.name}`}
        /*
          Só aparece onde existe hover. Em toque, um botão extra sobre cada
          foto polui a grade — e ali o link do card já leva à página completa.
        */
        className="absolute inset-x-0 bottom-0 hidden translate-y-full items-center justify-center gap-2 bg-creme/95 py-3 text-nano uppercase tracking-caps-wide text-tinta opacity-0 transition-[opacity,translate] duration-500 ease-editorial group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 [@media(hover:hover)]:flex"
      >
        <Eye className="size-3.5" strokeWidth={1.5} />
        Ver rápido
      </button>

      {open &&
        createPortal(
          <div
            data-state={state}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 data-[state=closing]:pointer-events-none md:p-8"
          >
            {/* Fundo: clique fora fecha. É um irmão do painel, não um pai, para
                que o clique dentro do painel nunca borbulhe até aqui. */}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={close}
              className={cn(
                'absolute inset-0 cursor-default bg-tinta/70',
                state === 'open'
                  ? 'animate-quickview-backdrop-in'
                  : 'animate-quickview-backdrop-out',
              )}
            />

            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={`qv-title-${product.id}`}
              className={cn(
                'relative grid max-h-[calc(100dvh-2rem)] md:max-h-[90dvh] w-full max-w-4xl overflow-y-auto bg-background md:grid-cols-2',
                state === 'open'
                  ? 'animate-quickview-in'
                  : 'animate-quickview-out',
              )}
            >
              <button
                type="button"
                onClick={close}
                aria-label={labels.closeQuickView}
                className="absolute right-0 top-0 z-10 inline-flex size-12 items-center justify-center text-texto transition-colors duration-300 ease-editorial hover:text-vinho"
              >
                <X className="size-5" strokeWidth={1.5} />
              </button>

              {/* ── Coluna da foto ───────────────────────────────────────── */}
              <div className="flex flex-col gap-2 bg-secondary p-2">
                <div className="relative aspect-square overflow-hidden bg-muted sm:aspect-[4/5]">
                  <SmartImage
                    src={images[activeImage] ?? images[0]}
                    alt={product.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 40vw"
                    className="object-cover"
                  />
                </div>

                {images.length > 1 && (
                  <ul className="flex gap-2 overflow-x-auto pb-1">
                    {images.map((src, i) => (
                      <li key={src}>
                        <button
                          type="button"
                          onClick={() => setActiveImage(i)}
                          aria-label={`Ver foto ${i + 1} de ${images.length}`}
                          aria-current={i === activeImage}
                          className={cn(
                            'relative block size-11 overflow-hidden border transition-colors',
                            i === activeImage
                              ? 'border-vinho'
                              : 'border-transparent hover:border-border',
                          )}
                        >
                          <SmartImage
                            src={src}
                            alt=""
                            fill
                            sizes="44px"
                            className="object-cover"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* ── Coluna dos detalhes ──────────────────────────────────── */}
              <div className="flex flex-col gap-5 p-5 sm:p-8 md:p-10">
                <div className="flex flex-col gap-2">
                  <span className="text-nano uppercase tracking-caps-wide text-pedra">
                    {categoryLabel}
                  </span>
                  <h2
                    id={`qv-title-${product.id}`}
                    className="font-heading text-3xl text-texto text-balance"
                  >
                    {product.name}
                  </h2>
                </div>

                <p className="flex items-baseline gap-3">
                  <span className="text-xl font-medium tracking-[0.05em] text-texto">
                    {formatCurrency(price)}
                  </span>
                  {hasDiscount && (
                    <span className="text-sm text-pedra line-through">
                      {formatCurrency(product.price)}
                    </span>
                  )}
                </p>

                <p className="text-sm leading-prose text-muted-foreground">
                  {product.description || product.shortDescription}
                </p>

                <ProductPurchase
                  product={product}
                  labels={labels}
                  stockLabel={stockLabel}
                />

                <LocaleLink
                  href={`/produtos/${product.slug}`}
                  className="link-underline mt-auto inline-flex w-fit items-center gap-2 pt-2 text-micro uppercase tracking-caps text-texto transition-colors duration-300 ease-editorial hover:text-vinho"
                >
                  Ver página completa
                  <ArrowRight className="size-3.5" strokeWidth={1.5} />
                </LocaleLink>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
