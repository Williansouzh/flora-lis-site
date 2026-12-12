import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { KeyRound, Users } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { PlatformTenantUser } from '@/lib/repositories/tenant.repository.api'
import { loadErrorStatus, platformFetcher } from './platform-fetcher'
import { PlatformLoadErrorNotice } from './platform-load-error'

const ROLE_LABELS: Record<PlatformTenantUser['role'], string> = {
  superadmin: 'Superadmin', master: 'Proprietário', gerente: 'Gerente',
}

export function TenantUsers({ tenantId }: { tenantId: string }) {
  const t = useTranslations('admin.platform')
  const { data, isLoading, error, mutate } = useSWR<{ users: PlatformTenantUser[] }>(
    `/api/admin/platform/tenants/${tenantId}/users`, platformFetcher,
  )
  const users = data?.users ?? []
  const [resettingId, setResettingId] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  async function handleReset(user: PlatformTenantUser) {
    if (password.length < 8) {
      setFeedback(t('users.passwordTooShort'))
      return
    }
    setFeedback(null)
    const response = await adminFetch(
      `/api/admin/platform/tenants/${tenantId}/users/${user.id}/password`,
      { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) },
    )
    if (response.ok) {
      setFeedback(`Senha de ${user.email} redefinida.`)
      setResettingId(null)
      setPassword('')
    } else {
      const body = await response.json().catch(() => ({})) as { error?: string }
      setFeedback(body.error ?? 'Erro ao redefinir a senha.')
    }
  }

  return <div className="mt-4">
    <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-foreground">
      <Users className="size-4" /> {t('users.title')}
    </p>
    {error ? <PlatformLoadErrorNotice status={loadErrorStatus(error)} onRetry={() => void mutate()} /> :
      isLoading ? <p className="text-sm text-texto-suave">{t('users.loading')}</p> : users.length === 0 ?
      <p className="text-sm text-texto-suave">{t('users.empty')}</p> :
      <ul className="divide-y divide-border rounded-lg border border-border bg-background">
        {users.map((user) => <li key={user.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">
            {user.name} <span className="font-normal text-texto-suave">— {user.email}</span>
          </span><span className="text-xs text-texto-suave">{ROLE_LABELS[user.role]}</span></span>
          {resettingId === user.id ? <span className="flex items-center gap-2">
            <Input name="new-password" aria-label={`Nova senha de ${user.name}`} type="password"
              autoComplete="new-password" placeholder={t('users.newPassword')} value={password}
              onChange={(event) => setPassword(event.target.value)} className="h-8 w-44 text-sm" autoFocus />
            <Button size="sm" onClick={() => void handleReset(user)}>{t('users.save')}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setResettingId(null); setPassword('') }}>{t('users.cancel')}</Button>
          </span> : <Button size="sm" variant="outline" onClick={() => { setResettingId(user.id); setFeedback(null) }}>
            <KeyRound className="size-3.5" /> {t('users.resetPassword')}
          </Button>}
        </li>)}
      </ul>}
    {feedback && <p className="mt-2 text-xs text-texto-suave">{feedback}</p>}
  </div>
}
