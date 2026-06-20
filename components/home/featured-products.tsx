import Link from "next/link"
import type { Product } from "@/types/product"
import { SectionHeading } from "@/components/shared/section-heading"
import { ProductGrid } from "@/components/products/product-grid"
import { Button } from "@/components/ui/button"

export function FeaturedProducts({ products }: { products: Product[] }) {
  return (
    <section className="bg-background py-12 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <SectionHeading
          eyebrow="Selecionados a dedo"
          title="Favoritos da estação"
          description="Os arranjos mais amados por nossos clientes, prontos para entrega no mesmo dia."
        />
        <div className="mt-8">
          <ProductGrid products={products} />
        </div>
        <div className="mt-8 flex justify-center">
          <Button asChild size="lg" variant="outline">
            <Link href="/produtos">Ver todos os produtos</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
