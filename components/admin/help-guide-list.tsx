'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { BookOpen, ChevronRight, Search } from 'lucide-react'

export interface HelpGuideCard {
  key: string
  title: string
  description: string
  topics: string
}

/* Sem catálogo no cliente: todo texto chega pronto do servidor. */
export function HelpGuideList({ guides, searchLabel, noResults }: {
  guides: HelpGuideCard[]
  searchLabel: string
  noResults: string
}) {
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return guides
    return guides.filter((guide) =>
      `${guide.title} ${guide.description} ${guide.topics}`.toLowerCase().includes(needle),
    )
  }, [guides, query])

  return (
    <>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-texto-suave" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={searchLabel}
          aria-label={searchLabel}
          className="h-12 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-base outline-none focus:border-vinho/40 focus:ring-2 focus:ring-vinho/20 sm:h-14"
        />
      </label>

      {visible.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-texto-suave">
          {noResults}
        </p>
      ) : (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          {visible.map((guide) => (
            <Link
              key={guide.key}
              href={`/admin/ajuda/${guide.key}`}
              className="group min-h-11 rounded-xl border border-border bg-background p-4 outline-none transition hover:border-vinho/40 hover:shadow-sm focus-visible:border-vinho/40 focus-visible:ring-2 focus-visible:ring-vinho/30 sm:p-5"
            >
              <BookOpen className="size-5 text-vinho" aria-hidden />
              <h2 className="mt-3 flex items-center justify-between gap-2 break-words font-semibold text-bordo">
                {guide.title}
                <ChevronRight className="size-4 shrink-0 text-texto-suave transition group-hover:translate-x-0.5" />
              </h2>
              <p className="mt-1 text-sm leading-6 text-texto-suave">{guide.description}</p>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
