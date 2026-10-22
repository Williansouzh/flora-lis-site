import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getFormatter, getTranslations } from 'next-intl/server'
import { appLogRepository } from '@/lib/repositories'
import { requireSuperAdminSession } from '@/lib/services/auth.service'
import { AdminPageHeader } from '@/components/admin/admin-page-header'
import {
  APP_LOG_LEVELS,
  APP_LOG_RETENTION_DAYS,
  type AppLogFilters,
  type AppLogLevel,
  type AppLogPage,
} from '@/lib/repositories/app-log.repository.api'

export const dynamic = 'force-dynamic'

const LEVEL_STYLES: Record<AppLogLevel, string> = {
  warn: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  error: 'bg-destructive/10 text-destructive',
  fatal: 'bg-destructive text-destructive-foreground',
}

const FIELD =
  'border border-border bg-background px-3 py-2 text-sm text-foreground'

function pageHref(page: number, filters: AppLogFilters): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value)
  }
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return `/admin/plataforma/logs${query ? `?${query}` : ''}`
}

/**
 * Avisos e erros da API, de todas as lojas. Server Component com filtros em
 * formulário GET: o estado vive na URL, então dá para colar o link de um
 * filtro numa conversa de suporte.
 */
export default async function AppLogsPage({
  searchParams,
}: {
  searchParams: Promise<AppLogFilters & { page?: string }>
}) {
  const session = await requireSuperAdminSession()
  if (!session) redirect('/admin/dashboard')

  const t = await getTranslations('admin.platform.logs')
  const format = await getFormatter()
  const { page: rawPage, ...raw } = await searchParams
  const page = Math.max(1, Number(rawPage) || 1)
  const filters: AppLogFilters = {
    level: raw.level || undefined,
    context: raw.context || undefined,
    tenant: raw.tenant || undefined,
    q: raw.q || undefined,
  }

  let result: AppLogPage | null = null
  try {
    result = await appLogRepository.list(page, filters)
  } catch {
    result = null
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description', { days: APP_LOG_RETENTION_DAYS })}
      />

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 border border-border bg-card p-4"
      >
        <label className="flex flex-col gap-1 text-xs text-texto-suave">
          {t('level')}
          <select name="level" defaultValue={filters.level ?? ''} className={FIELD}>
            <option value="">{t('allLevels')}</option>
            {APP_LOG_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-texto-suave">
          {t('context')}
          <select name="context" defaultValue={filters.context ?? ''} className={FIELD}>
            <option value="">{t('allContexts')}</option>
            {result?.contexts.map((context) => (
              <option key={context} value={context}>
                {context}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-texto-suave">
          {t('tenant')}
          <input
            name="tenant"
            defaultValue={filters.tenant ?? ''}
            className={`${FIELD} w-40`}
          />
        </label>
        <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-xs text-texto-suave">
          {t('search')}
          <input name="q" defaultValue={filters.q ?? ''} className={FIELD} />
        </label>
        <button
          type="submit"
          className="border border-foreground bg-foreground px-4 py-2 text-sm text-background transition-opacity hover:opacity-90"
        >
          {t('filter')}
        </button>
        <Link
          href="/admin/plataforma/logs"
          className="px-2 py-2 text-sm text-texto-suave hover:text-vinho"
        >
          {t('clear')}
        </Link>
      </form>

      {!result ? (
        <p className="border border-dashed border-destructive/40 p-12 text-center text-sm text-destructive">
          {t('unavailable')}
        </p>
      ) : result.items.length === 0 ? (
        <p className="border border-dashed border-border p-12 text-center text-sm text-texto-suave">
          {t('empty')}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="border-b border-border bg-muted/50 text-left">
                <tr className="text-xs uppercase tracking-wider text-texto-suave">
                  <th className="p-3 font-medium">{t('when')}</th>
                  <th className="p-3 font-medium">{t('level')}</th>
                  <th className="p-3 font-medium">{t('context')}</th>
                  <th className="p-3 font-medium">{t('message')}</th>
                  <th className="p-3 font-medium">{t('store')}</th>
                  <th className="p-3 font-medium">{t('request')}</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-b border-border/60 align-top last:border-0"
                  >
                    <td className="whitespace-nowrap p-3 text-texto-suave">
                      {format.dateTime(new Date(entry.createdAt), {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-medium uppercase ${LEVEL_STYLES[entry.level] ?? ''}`}
                      >
                        {entry.level}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-3 font-mono text-xs text-texto-suave">
                      {entry.context || '—'}
                    </td>
                    <td className="max-w-xl p-3">
                      <p className="break-words font-mono text-xs text-foreground">
                        {entry.message || '—'}
                      </p>
                      {entry.stack && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs text-texto-suave hover:text-vinho">
                            {t('stack')}
                          </summary>
                          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap bg-muted/50 p-3 text-[11px] leading-relaxed text-texto-suave">
                            {entry.stack}
                          </pre>
                        </details>
                      )}
                    </td>
                    <td className="whitespace-nowrap p-3 text-texto-suave">
                      {entry.tenantSlug ? (
                        <Link
                          href={pageHref(1, { ...filters, tenant: entry.tenantSlug })}
                          className="hover:text-vinho"
                        >
                          {entry.tenantSlug}
                        </Link>
                      ) : (
                        <span className="italic">{t('platform')}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap p-3 font-mono text-xs text-texto-suave">
                      {entry.requestId ? (
                        <Link
                          href={pageHref(1, { q: entry.requestId })}
                          className="hover:text-vinho"
                          title={entry.requestId}
                        >
                          {entry.requestId.slice(0, 8)}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.pages > 1 && (
            <nav
              className="flex items-center justify-between gap-4 text-sm"
              aria-label={t('pagination')}
            >
              <span className="text-texto-suave">
                {t('page', { page, pages: result.pages, total: result.total })}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link
                    href={pageHref(page - 1, filters)}
                    className="border border-border px-3 py-1.5 transition-colors hover:border-vinho hover:text-vinho"
                  >
                    {t('previous')}
                  </Link>
                )}
                {page < result.pages && (
                  <Link
                    href={pageHref(page + 1, filters)}
                    className="border border-border px-3 py-1.5 transition-colors hover:border-vinho hover:text-vinho"
                  >
                    {t('next')}
                  </Link>
                )}
              </span>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
