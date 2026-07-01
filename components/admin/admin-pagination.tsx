'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AdminPaginationProps {
  page: number
  pages: number
  onPageChange: (page: number) => void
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

/** Paginação client-side para as listagens do painel admin (controlada). */
export function AdminPagination({ page, pages, onPageChange }: AdminPaginationProps) {
  if (pages <= 1) return null

  const visible = getVisiblePages(page, pages)

  return (
    <nav
      aria-label="Paginação"
      className="mt-6 flex items-center justify-center gap-1"
    >
      <Button
        variant="outline"
        size="icon"
        aria-label="Página anterior"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      {visible.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-2 text-texto-suave">
            …
          </span>
        ) : (
          <Button
            key={p}
            variant={p === page ? 'default' : 'outline'}
            size="icon"
            aria-label={`Página ${p}`}
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onPageChange(p)}
          >
            {p}
          </Button>
        ),
      )}

      <Button
        variant="outline"
        size="icon"
        aria-label="Próxima página"
        disabled={page >= pages}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  )
}
