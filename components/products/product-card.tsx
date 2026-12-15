import type { Product } from '@/types/product'
import { purchaseLabelsFrom } from '@/lib/i18n/purchase-labels'
import { useTranslations } from 'next-intl'
import { LocaleLink } from '@/components/i18n/locale-link'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { Play } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { AddToCartButton } from './add-to-cart-button'
import { QuickView } from './quick-view'

export function ProductCard({
  product,
  priority = false,
  showFeaturedBadge = true,
  categoryLabel,
}: {
  product: Product
  /** Above-the-fold (primeiros cards do grid): carrega com prioridade. */
  priority?: boolean
  /**
   * Exibe o selo "Destaque". Desligue onde TODOS os itens são destaque (a
   * seção de destaques da home) — selo em tudo não destaca nada.
   */
  showFeaturedBadge?: boolean
  /**
   * Rótulo da categoria já resolvido. Vem por prop, e não de um hook, para
   * que o card NÃO arraste o runtime de i18n ao bundle da vitrine — ver
   * `lib/i18n/server-labels`.
   */
  categoryLabel: string
}) {
  const t = useTranslations('products.card')
  const tp = useTranslations('products.purchase')
  const tpg = useTranslations('storefront.pages.product')
  /*
   * Resolvido AQUI, uma vez, e repassado ao botão e à visualização rápida:
   * este componente ainda roda no servidor, os dois filhos não.
   */
  const purchaseLabels = purchaseLabelsFrom(tp)
  const soldOut = product.stock === 0
  const price = product.discountPrice ?? product.price
  // Segunda foto do catálogo — habilita o cross-fade do modo "swap". Sem ela, o
  // card cai no zoom (o CSS trata o fallback via `.product-card--has-alt`).
  const altImage = product.images[1]

  return (
    /* `product-card`: gancho do acabamento/hover escolhido pela loja (globals.css). */
    <article
      className={cn(
        'product-card group relative flex h-full flex-col bg-background',
        altImage && 'product-card--has-alt',
      )}
    >
      {/*
        O gatilho da visualização rápida é irmão do <LocaleLink>, não filho: <button>
        dentro de <a> é HTML inválido e quebra a navegação por teclado.
      */}
      <div className="product-card__media relative overflow-hidden bg-secondary">
        <LocaleLink
          href={`/produtos/${product.slug}`}
          className="absolute inset-0 block"
          aria-label={`Ver detalhes de ${product.name}`}
        >
          <SmartImage
            src={product.images[0] || '/placeholder.svg'}
            alt={product.name}
            fill
            priority={priority}
            sizes="(max-width: 768px) 50vw, (max-width: 1024px) 34vw, 25vw"
            className="product-card__img object-cover"
          />

          {/* Modo "swap": 2ª foto por cima, revelada no hover (só se existir). */}
          {altImage && (
            <SmartImage
              src={altImage}
              alt=""
              aria-hidden
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1024px) 34vw, 25vw"
              className="product-card__img product-card__img--alt object-cover"
            />
          )}

          {/* Modo "overlay": véu + rótulo, revelado no hover. Decorativo. */}
          <span className="product-card__overlay" aria-hidden>
            <span className="product-card__overlay-label">{t('details')}</span>
          </span>

          {showFeaturedBadge && product.isFeatured && !soldOut && (
            <span className="absolute left-0 top-0 bg-creme px-3 py-1.5 text-nano font-medium uppercase tracking-caps-wide text-vinho">
              {t('featured')}
            </span>
          )}
          {/* Só o pôster da foto: o vídeo em si não é baixado na listagem. */}
          {Boolean(product.videos?.length) && (
            <span
              role="img"
              aria-label={t('hasVideo')}
              className="absolute bottom-3 left-3 flex size-7 items-center justify-center rounded-full bg-tinta/70 text-creme"
            >
              <Play className="size-3 fill-current" aria-hidden />
            </span>
          )}
          {soldOut && (
            <span className="absolute inset-0 flex items-center justify-center bg-creme/70">
              <span className="bg-tinta px-4 py-1.5 text-nano font-medium uppercase tracking-caps-wide text-creme">
                {t('soldOut')}
              </span>
            </span>
          )}
        </LocaleLink>

        {/* Atalho para o carrinho sem sair da grade. O link acima continua
            existindo: é dele que vêm URL compartilhável e indexação. */}
        {!soldOut && (
          <QuickView
            product={product}
            categoryLabel={categoryLabel}
            labels={purchaseLabels}
            stockLabel={tpg('inStock', { count: product.stock })}
          />
        )}
      </div>

      <div className="product-card__body flex flex-1 flex-col gap-2 py-4 sm:py-6">
        <span className="text-nano uppercase tracking-caps-wide text-texto-suave">
          {categoryLabel}
        </span>
        <h3 className="font-heading text-lg font-light leading-snug text-texto text-balance">
          <LocaleLink
            href={`/produtos/${product.slug}`}
            className="link-underline transition-colors duration-300 ease-editorial hover:text-vinho"
          >
            {product.name}
          </LocaleLink>
        </h3>
        <p className="line-clamp-2 text-xs leading-prose text-muted-foreground">
          {product.shortDescription}
        </p>

        <div className="mt-auto flex flex-col gap-3 pt-4">
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="whitespace-nowrap text-nano uppercase tracking-[0.1em] text-texto-suave">
              {t('from')}
            </span>
            <span className="text-[0.8125rem] font-medium tracking-[0.05em] text-texto">
              {formatCurrency(price)}
            </span>
          </p>
          <AddToCartButton
            product={product}
            variant="quiet"
            label={t('add')}
            className="w-full"
            labels={purchaseLabels}
          />
        </div>
      </div>
    </article>
  )
}
