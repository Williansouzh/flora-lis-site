import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton'
import { useTranslations } from 'next-intl'

/**
 * Esqueleto da vitrine, no formato exato do `ProductCard`.
 *
 * Reusa `.product-grid` e `.product-card__media` — as MESMAS classes do card
 * real. É o que garante que o esqueleto acompanhe a grade escolhida pela loja
 * (2, 3 ou 4 colunas) e a proporção de foto configurada, sem repetir nenhuma
 * dessas regras aqui. Um esqueleto com grade própria mente sobre o layout e
 * produz um salto quando o conteúdo chega.
 */
export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  const t = useTranslations('products.grid')
  return (
    <SkeletonGroup
      label={t('loading')}
      className="product-grid gap-x-4 gap-y-8"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="product-card__media w-full" />
          <Skeleton height="0.75rem" width="35%" />
          <Skeleton height="1rem" width="75%" />
          <Skeleton height="0.875rem" width="45%" />
        </div>
      ))}
    </SkeletonGroup>
  )
}
