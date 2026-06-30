import Link from "next/link"
import type { Product } from "@/types/product"
import { formatCurrency } from "@/lib/utils/format"
import { Badge } from "@/components/ui/badge"
import { SmartImage } from "@/components/ui/smart-image"
import { AddToCartButton } from "./add-to-cart-button"
import { CATEGORY_LABELS } from "@/lib/constants"

export function ProductCard({
  product,
  priority = false,
}: {
  product: Product
  /** Above-the-fold (primeiros cards do grid): carrega com prioridade. */
  priority?: boolean
}) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/20 hover:shadow-lg">
      <Link
        href={`/produtos/${product.slug}`}
        className="relative block aspect-square overflow-hidden bg-muted"
        aria-label={`Ver detalhes de ${product.name}`}
      >
        <SmartImage
          src={product.images[0] || "/placeholder.svg"}
          alt={product.name}
          fill
          priority={priority}
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {product.isFeatured && (
          <Badge className="absolute left-3 top-3" variant="dourado">
            Destaque
          </Badge>
        )}
        {product.stock === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <span className="rounded-full bg-foreground px-4 py-1 text-sm font-medium text-background">Esgotado</span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">
          {CATEGORY_LABELS[product.category]}
        </span>
        <h3 className="font-serif text-lg leading-tight text-foreground text-balance">
          <Link href={`/produtos/${product.slug}`} className="hover:text-primary">
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{product.shortDescription}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="font-serif text-xl text-foreground">{formatCurrency(product.price)}</span>
        </div>
        <AddToCartButton product={product} className="mt-1 w-full" />
      </div>
    </article>
  )
}
