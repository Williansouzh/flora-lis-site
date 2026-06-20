import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium tracking-wide',
  {
    variants: {
      variant: {
        rosa: 'bg-rosa-suave text-vinho',
        dourado: 'bg-dourado-claro text-texto',
        vinho: 'bg-vinho text-primary-foreground',
        neutral: 'bg-secondary text-secondary-foreground',
        esgotado: 'bg-texto-suave/15 text-texto-suave',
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
