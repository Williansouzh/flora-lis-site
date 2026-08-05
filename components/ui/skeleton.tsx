import { cn } from '@/lib/utils'

/**
 * Bloco de esqueleto — a forma do conteúdo que ainda não chegou.
 *
 * A cor NÃO é cinza genérico: sai de `--skeleton-base`/`--skeleton-sheen`,
 * derivadas da paleta da loja em `StoreThemeStyle`. Um #e5e5e5 no meio de uma
 * vitrine pergaminho lê como erro de carregamento, não como espera.
 *
 * `aria-hidden` sempre: o esqueleto é decoração. Quem anuncia a espera é o
 * `role="status"` do contêiner que o agrupa (ver `SkeletonGroup`) — senão o
 * leitor de tela recitaria uma dúzia de caixas vazias.
 */
export function Skeleton({
  className,
  width,
  height,
  radius,
}: {
  className?: string
  /** Valores CSS diretos, para quando a classe não expressa (ex.: `'62%'`). */
  width?: string
  height?: string
  radius?: string
}) {
  return (
    <span
      aria-hidden
      className={cn('skeleton block', className)}
      style={{ width, height, borderRadius: radius }}
    />
  )
}

/**
 * Agrupa esqueletos numa única região anunciada. É o par obrigatório do
 * `Skeleton`: sem ele, a espera é invisível para quem não vê a tela.
 */
export function SkeletonGroup({
  label,
  className,
  children,
}: {
  /** O que está carregando, em palavras: "Carregando produtos". */
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className={className}>
      {children}
    </div>
  )
}
