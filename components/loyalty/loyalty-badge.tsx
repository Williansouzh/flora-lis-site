import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils/format'
import type { LoyaltyWallet } from '@/types/loyalty'

/**
 * Nível atual e o que falta para o próximo.
 *
 * A barra mostra o requisito MAIS ATRASADO (a API já devolve assim). Exibir a
 * média dos três daria a sensação de estar quase lá quando ainda falta metade
 * do valor gasto — e promessa de nível que não chega custa mais confiança do
 * que o nível traz.
 */
export function LoyaltyBadge({ wallet }: { wallet: LoyaltyWallet }) {
  const { current, next, progress, missing } = wallet.tier

  return (
    <div className="rounded-xl border border-border bg-card px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm text-texto-suave">Seu nível</span>
          <Badge variant={current ? 'vinho' : 'neutral'}>
            {current?.name ?? 'Ainda sem nível'}
          </Badge>
        </div>
        {current && (current.discountPercent > 0 || current.freeShipping) && (
          <span className="text-sm text-musgo">
            {[
              current.discountPercent > 0
                ? `${current.discountPercent}% de desconto`
                : '',
              current.freeShipping ? 'frete grátis' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
      </div>

      {next && (
        <div className="mt-3">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            aria-label={`Progresso até ${next.name}`}
          >
            <div
              className="h-full rounded-full bg-vinho transition-[width] duration-500"
              style={{ width: `${Math.max(2, Math.round(progress * 100))}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-texto-suave">
            Para <strong className="text-foreground">{next.name}</strong>:{' '}
            {describeMissing(missing)}
          </p>
        </div>
      )}
    </div>
  )
}

function describeMissing(missing: LoyaltyWallet['tier']['missing']): string {
  const parts: string[] = []
  if (missing.orders > 0) {
    parts.push(`${missing.orders} pedido${missing.orders > 1 ? 's' : ''}`)
  }
  if (missing.flowerKinds > 0) {
    parts.push(
      `${missing.flowerKinds} tipo${missing.flowerKinds > 1 ? 's' : ''} de flor`,
    )
  }
  if (missing.spent > 0) parts.push(`${formatCurrency(missing.spent)} em compras`)
  return parts.length ? `faltam ${parts.join(', ')}` : 'você já cumpriu tudo'
}
