import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function AdminPageHeader({ title, description, action, className }: {
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h1 className="text-2xl text-foreground sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-1">{action}</div>}
    </header>
  )
}
