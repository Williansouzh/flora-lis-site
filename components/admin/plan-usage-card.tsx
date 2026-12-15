import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Gem, Package } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TenantMe } from '@/lib/repositories/tenant.repository.api'

/**
 * Uso do plano no dashboard. Transforma o limite em funil: o lojista vê que
 * está chegando no teto ANTES de esbarrar num erro ao cadastrar o 26º produto.
 * Some no plano Profissional (produtos ilimitados).
 */
export function PlanUsageCard({ tenant }: { tenant: TenantMe }) {
  const ts = useTranslations('admin.shell')
  const max = tenant.limits.maxProducts
  if (max === null) return null // plano ilimitado

  const used = tenant.usage.products
  const pct = Math.min(100, Math.round((used / max) * 100))
  const isFull = used >= max
  const isNear = !isFull && pct >= 80

  return (
    <section
      className={cn(
        'rounded-xl border bg-background p-5',
        isFull
          ? 'border-destructive/40 bg-destructive/5'
          : isNear
            ? 'border-dourado/50 bg-dourado/5'
            : 'border-border',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Package className="size-4 text-dourado" />
          <p className="text-sm text-foreground">
            <strong>
              {used} de {max}
            </strong>{' '}
            produtos <span className="text-texto-suave">· plano {tenant.planLabel}</span>
          </p>
        </div>
        <Link
          href="/admin/plano"
          className="inline-flex items-center gap-1.5 min-h-11 rounded-full bg-vinho px-4 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-vinho-escuro"
        >
          <Gem className="size-3.5" />
          {isFull ? 'Liberar produtos ilimitados' : 'Fazer upgrade'}
        </Link>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-creme">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            isFull ? 'bg-destructive' : isNear ? 'bg-dourado' : 'bg-vinho',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      {isFull && (
        <p className="mt-2 text-xs text-destructive">
          Você atingiu o limite do plano Grátis. Faça upgrade para cadastrar mais
          produtos.
        </p>
      )}
      {isNear && (
        <p className="mt-2 text-xs text-texto-suave">
          {ts('planLimit')}
        </p>
      )}
    </section>
  )
}
