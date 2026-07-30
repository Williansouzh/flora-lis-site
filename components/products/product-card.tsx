import Link from 'next/link'
import type { Product } from '@/types/product'
import { formatCurrency } from '@/lib/utils/format'
import { SmartImage } from '@/components/ui/smart-image'
import { AddToCartButton } from './add-to-cart-button'
import { QuickView } from './quick-view'
import { CATEGORY_LABELS } from '@/lib/constants'

export function ProductCard({
  product,
  priority = false,
  showFeaturedBadge = true,
}: {
  product: Product
  /** Above-the-fold (primeiros cards do grid): carrega com prioridade. */
  priority?: boolean
  /**
   * Exibe o selo "Destaque". Desligue onde TODOS os itens são destaque (a
   * seção de destaques da home) — selo em tudo não destaca nada.
   */
  showFeaturedBadge?: boolean
}) {
  const soldOut = product.stock === 0
  const price = product.discountPrice ?? product.price

  return (
    /* `product-card`: gancho do acabamento escolhido pela loja (ver globals.css). */
    <article className="product-card group relative flex h-full flex-col bg-background">
      {/*
        O gatilho da visualização rápida é irmão do <Link>, não filho: <button>
        dentro de <a> é HTML inválido e quebra a navegação por teclado.
      */}
      <div className="product-card__media relative overflow-hidden bg-secondary">
        <Link
          href={`/produtos/${product.slug}`}
          className="absolute inset-0 block"
          aria-label={`Ver detalhes de ${product.name}`}
        >
          <SmartImage
            src={product.images[0] || '/placeholder.svg'}
            alt={product.name}
            fill
            priority={priority}
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform duration-[800ms] ease-editorial group-hover:scale-[1.04]"
          />

          {showFeaturedBadge && product.isFeatured && !soldOut && (
            <span className="absolute left-0 top-0 bg-creme px-3 py-1.5 text-[0.5rem] font-medium uppercase tracking-[0.2em] text-vinho">
              Destaque
            </span>
          )}
          {soldOut && (
            <span className="absolute inset-0 flex items-center justify-center bg-creme/70">
              <span className="bg-tinta px-4 py-1.5 text-[0.5rem] font-medium uppercase tracking-[0.2em] text-creme">
                Esgotado
              </span>
            </span>
          )}
        </Link>

        {/* Atalho para o carrinho sem sair da grade. O link acima continua
            existindo: é dele que vêm URL compartilhável e indexação. */}
        {!soldOut && <QuickView product={product} />}
      </div>

      <div className="product-card__body flex flex-1 flex-col gap-2 py-6">
        <span className="text-[0.625rem] uppercase tracking-[0.2em] text-texto-suave">
          {CATEGORY_LABELS[product.category]}
        </span>
        <h3 className="font-heading text-lg font-light leading-snug text-texto text-balance">
          <Link
            href={`/produtos/${product.slug}`}
            className="link-underline transition-colors duration-300 ease-editorial hover:text-vinho"
          >
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 text-xs leading-[1.8] text-muted-foreground">
          {product.shortDescription}
        </p>

        <div className="mt-auto flex flex-col gap-3 pt-4">
          <p className="flex items-baseline gap-2">
            <span className="text-[0.625rem] uppercase tracking-[0.1em] text-texto-suave">
              a partir de
            </span>
            <span className="text-[0.8125rem] font-medium tracking-[0.05em] text-texto">
              {formatCurrency(price)}
            </span>
          </p>
          <AddToCartButton
            product={product}
            variant="quiet"
            label="Adicionar"
            className="w-full"
          />
        </div>
      </div>
    </article>
  )
}
