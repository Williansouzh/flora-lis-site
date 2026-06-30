import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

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

export function ProductPagination({ page, pages, searchParams }: ProductPaginationProps) {
  if (pages <= 1) return null

  const visible = getVisiblePages(page, pages)

  return (
    <nav
      aria-label="Paginação de produtos"
      className="mt-12 flex items-center justify-center gap-1"
    >
      <Link
        href={buildUrl(searchParams, page - 1)}
        aria-disabled={page <= 1}
        tabIndex={page <= 1 ? -1 : undefined}
        className={page <= 1 ? 'pointer-events-none opacity-40' : ''}
      >
        <Button variant="outline" size="icon" aria-label="Página anterior">
          <ChevronLeft className="h-4 w-4" />
        </Button>
      </Link>

      {visible.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-2 text-muted-foreground">
            …
          </span>
        ) : (
          <Link key={p} href={buildUrl(searchParams, p)}>
            <Button
              variant={p === page ? 'default' : 'outline'}
              size="icon"
              aria-label={`Página ${p}`}
              aria-current={p === page ? 'page' : undefined}
            >
              {p}
            </Button>
          </Link>
        ),
      )}

      <Link
        href={buildUrl(searchParams, page + 1)}
        aria-disabled={page >= pages}
        tabIndex={page >= pages ? -1 : undefined}
        className={page >= pages ? 'pointer-events-none opacity-40' : ''}
      >
        <Button variant="outline" size="icon" aria-label="Próxima página">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </Link>
    </nav>
  )
}
