import { auditRepository } from '@/lib/repositories'
import { getTranslations } from 'next-intl/server'
import {
  AUDIT_ACTION_LABELS,
  SENSITIVE_ACTIONS,
  type AuditAction,
} from '@/lib/repositories/audit.repository.api'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

const ROLE_LABELS: Record<string, string> = {
  master: 'Dono',
  gerente: 'Gerente',
  superadmin: 'Plataforma',
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Trilha de auditoria da loja. Responde "quem mexeu nisso e quando" — a
 * primeira pergunta quando algo some ou muda sem explicação num painel com
 * mais de uma pessoa.
 */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const tp = await getTranslations('admin.shell.pages.audit')
  const { page: rawPage } = await searchParams
  const page = Math.max(1, Number(rawPage) || 1)
  const { items, total, pages } = await auditRepository.list(page)

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-heading text-3xl text-foreground">{tp('title')}</h1>
        <p className="mt-1 text-sm text-texto-suave">
          Histórico das ações administrativas desta loja. Registros são mantidos
          por 1 ano e não podem ser editados nem apagados.
        </p>
      </header>

      {items.length === 0 ? (
        <p className="border border-dashed border-border p-12 text-center text-sm text-texto-suave">
          Nenhuma ação registrada ainda.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[48rem] text-sm">
              <thead className="border-b border-border bg-muted/50 text-left">
                <tr className="text-xs uppercase tracking-wider text-texto-suave">
                  <th className="p-3 font-medium">{tp('when')}</th>
                  <th className="p-3 font-medium">Ação</th>
                  <th className="p-3 font-medium">{tp('detail')}</th>
                  <th className="p-3 font-medium">Quem</th>
                  <th className="p-3 font-medium">{tp('source')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => {
                  const sensitive = SENSITIVE_ACTIONS.has(entry.action)
                  return (
                    <tr
                      key={entry.id}
                      className="border-b border-border/60 last:border-0"
                    >
                      <td className="whitespace-nowrap p-3 text-texto-suave">
                        {formatDateTime(entry.createdAt)}
                      </td>
                      <td className="p-3">
                        <span
                          className={
                            sensitive
                              ? 'inline-block bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive'
                              : 'text-foreground'
                          }
                        >
                          {AUDIT_ACTION_LABELS[entry.action as AuditAction] ??
                            entry.action}
                        </span>
                      </td>
                      <td className="p-3 text-texto-suave">
                        {entry.summary || '—'}
                      </td>
                      <td className="p-3">
                        <p className="text-foreground">
                          {entry.actorEmail || 'sistema'}
                        </p>
                        {entry.actorRole && (
                          <p className="text-xs text-texto-suave">
                            {ROLE_LABELS[entry.actorRole] ?? entry.actorRole}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-3 font-mono text-xs text-texto-suave">
                        {entry.ip || '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/*
            Paginação por link (e não a AdminPagination, que é controlada no
            cliente): esta página é um Server Component e a página atual vive
            na URL — assim o histórico do navegador e o "abrir em nova aba"
            funcionam de graça.
          */}
          {pages > 1 && (
            <nav
              className="flex items-center justify-between gap-4 text-sm"
              aria-label={tp('pagination')}
            >
              <span className="text-texto-suave">
                Página {page} de {pages} · {total} registro(s)
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link
                    href={`/admin/auditoria?page=${page - 1}`}
                    className="border border-border px-3 py-1.5 transition-colors hover:border-vinho hover:text-vinho"
                  >
                    Anterior
                  </Link>
                )}
                {page < pages && (
                  <Link
                    href={`/admin/auditoria?page=${page + 1}`}
                    className="border border-border px-3 py-1.5 transition-colors hover:border-vinho hover:text-vinho"
                  >
                    Próxima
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
