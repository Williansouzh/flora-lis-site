import type { Product } from "@/types/product"
import { ProductCard } from "./product-card"

export function ProductGrid({ products }: { products: Product[] }) {
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-16 text-center">
        <p className="font-serif text-xl text-foreground">Nenhum produto encontrado</p>
        <p className="text-sm text-muted-foreground">Tente ajustar os filtros ou volte mais tarde.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product, index) => (
        // Os primeiros 4 cards são above-the-fold em 1280px (grid de 4 colunas):
        // carregam com prioridade; o restante usa lazy-loading padrão.
        <ProductCard key={product.id} product={product} priority={index < 4} />
      ))}
    </div>
  )
}
