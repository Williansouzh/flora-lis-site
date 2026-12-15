import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { LocaleLink } from '@/components/i18n/locale-link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ProductPaginationProps {
  page: number
  pages: number
  searchParams: Record<string, string>
}

function buildUrl(searchParams: Record<string, string>, page: number): string {
  const params = new URLSearchParams(searchParams)
  if (page <= 1) {
    params.delete('pagina')
  } else {
    params.set('pagina', String(page))
  }
  const str = params.toString()
  return `/produtos${str ? `?${str}` : ''}`
}

function getVisiblePages(page: number, pages: number): (number | '...')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)

  const result: (number | '...')[] = [1]
  if (page > 3) result.push('...')
  for (let p = Math.max(2, page - 1); p <= Math.min(pages - 1, page + 1); p++) {
    result.push(p)
  }
  if (page < pages - 2) result.push('...')
  result.push(pages)
  return result
}

export function ProductPagination({
  page,
  pages,
  searchParams,
}: ProductPaginationProps) {
  const t = useTranslations('products.pagination')
  if (pages <= 1) return null

  const visible = getVisiblePages(page, pages)

  return (
    <nav
      aria-label={t('label')}
      className="mt-12 flex flex-wrap items-center justify-center gap-1.5"
    >
      <LocaleLink
        href={buildUrl(searchParams, page - 1)}
        aria-label={t('previous')}
        aria-disabled={page <= 1}
        tabIndex={page <= 1 ? -1 : undefined}
        className={cn(
          buttonVariants({ variant: 'outline', size: 'icon-lg' }),
          page <= 1 && 'pointer-events-none opacity-40',
        )}
      >
        <ChevronLeft className="h-4 w-4" />
      </LocaleLink>

      {visible.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-2 text-muted-foreground">
            …
          </span>
        ) : (
          <LocaleLink
            key={p}
            href={buildUrl(searchParams, p)}
            className={buttonVariants({
              variant: p === page ? 'default' : 'outline',
              size: 'icon-lg',
            })}
            aria-label={`Página ${p}`}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </LocaleLink>
        ),
      )}

      <LocaleLink
        href={buildUrl(searchParams, page + 1)}
        aria-label={t('next')}
        aria-disabled={page >= pages}
        tabIndex={page >= pages ? -1 : undefined}
        className={cn(
          buttonVariants({ variant: 'outline', size: 'icon-lg' }),
          page >= pages && 'pointer-events-none opacity-40',
        )}
      >
        <ChevronRight className="h-4 w-4" />
      </LocaleLink>
    </nav>
  )
}
