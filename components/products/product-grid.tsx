import type { Product } from "@/types/product"
import { ProductCard } from "./product-card"
import { useTranslations } from 'next-intl'

export function ProductGrid({ products }: { products: Product[] }) {
  const tc = useTranslations('products')
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-16 text-center">
        <p className="font-serif text-xl text-foreground">Nenhum produto encontrado</p>
        <p className="text-sm text-muted-foreground">Tente ajustar os filtros ou volte mais tarde.</p>
      </div>
    )
  }

  return (
    /* Colunas vêm de `data-grid-cols` no layout da vitrine (painel Aparência). */
    <div className="product-grid gap-x-4 gap-y-8">
      {products.map((product, index) => (
        <div
          key={product.id}
          className="animate-fade-up"
          style={{ animationDelay: `${Math.min(index, 7) * 60}ms` }}
        >
          <ProductCard
          categoryLabel={tc(`categories.${product.category}`)} product={product} priority={index < 4} />
        </div>
      ))}
    </div>
  )
}
