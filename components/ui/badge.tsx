import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/*
 * `rounded-lg` mapeia para --radius, então o formato do selo acompanha o
 * estilo de cantos do design system em vez de ser uma pílula fixa.
 *
 * As variantes de ESTADO (sucesso/alerta/perigo) existem para que a cor
 * signifique alguma coisa: "Ativo" em rosa é decoração, "Ativo" em verde é
 * informação que se lê sem ler a palavra.
 */
const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium tracking-wide',
  {
    variants: {
      variant: {
        rosa: 'bg-rosa-suave text-vinho',
        dourado: 'bg-dourado-claro text-texto',
        vinho: 'bg-vinho text-primary-foreground',
        neutral: 'bg-secondary text-secondary-foreground',
        esgotado: 'bg-texto-suave/15 text-texto-suave',
        sucesso: 'bg-musgo/12 text-musgo',
        alerta: 'bg-dourado/15 text-[color-mix(in_srgb,var(--dourado)_75%,black)]',
        perigo: 'bg-destructive/10 text-destructive',
      },
    },
    defaultVariants: { variant: 'rosa' },
  },
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
