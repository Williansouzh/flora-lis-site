'use client'

import { useState } from 'react'
import type { Locale } from '@/types/i18n'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { Users } from 'lucide-react'
import type { TeamUser } from '@/lib/repositories/team.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'
import { AddUserSection } from './team/add-user-section'
import { MyLocaleSection } from './team/my-locale-section'
import { MyPasswordSection } from './team/my-password-section'
import { TeamRow } from './team/team-row'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

/**
 * Página "Equipe": o master gerencia os usuários do painel; todos trocam a
 * própria senha. As invariantes (último master, auto-remoção) são da API —
 * aqui só refletimos os erros. Linha, convite e senha vivem em `team/`.
 */
export function TeamManager({
  currentUserId,
  isMaster,
  myLocale,
}: {
  currentUserId: string
  isMaster: boolean
  /** Preferência do operador; `null` = ainda não escolheu. */
  myLocale: Locale | null
}) {
  const tx = useTranslations('admin.team')
  const { data, mutate } = useSWR<{ users: TeamUser[] }>('/api/admin/team', fetcher)
  const users = data?.users ?? []

  const [error, setError] = useState<string | null>(null)

  async function callApi(input: string, init: RequestInit): Promise<boolean> {
    setError(null)
    const res = await adminFetch(input, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    })
    if (!res.ok && res.status !== 204) {
      const body = await res.json().catch(() => ({}))
      setError(body.error ?? 'Erro inesperado.')
      return false
    }
    await mutate()
    return true
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Users className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">{tx('title')}</h1>
          <p className="text-texto-suave">{tx('description')}</p>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* ─── Lista da equipe ─── */}
      <section className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-texto-suave">
              <th className="px-4 py-3 font-medium">{tx('name')}</th>
              <th className="px-4 py-3 font-medium">{tx('email')}</th>
              <th className="px-4 py-3 font-medium">{tx('role')}</th>
              {isMaster && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <TeamRow
                key={user.id}
                user={user}
                isSelf={user.id === currentUserId}
                isMaster={isMaster}
                onPatch={(patch) =>
                  callApi(`/api/admin/team/${user.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(patch),
                  })
                }
                onRemove={() =>
                  callApi(`/api/admin/team/${user.id}`, { method: 'DELETE' })
                }
              />
            ))}
          </tbody>
        </table>
      </section>

      {/* ─── Adicionar (somente master) ─── */}
      {isMaster && (
        <AddUserSection
          onCreate={(form) =>
            callApi('/api/admin/team', { method: 'POST', body: JSON.stringify(form) })
          }
        />
      )}

      {/* ─── Minha senha ─── */}
      <MyLocaleSection current={myLocale} />
      <MyPasswordSection />
    </div>
  )
}
