import { useState } from 'react'
import { KeyRound, LoaderCircle, ShieldCheck, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import type { TeamRole, TeamUser } from '@/lib/repositories/team.repository.api'
import { useTranslations } from 'next-intl'

const ROLE_LABELS: Record<TeamRole, string> = {
  master: 'Proprietário',
  gerente: 'Gerente',
  caixa: 'Caixa (balcão)',
}

/** Linha da tabela de equipe: papel, redefinição de senha e remoção. */
export function TeamRow({
  user,
  isSelf,
  isMaster,
  onPatch,
  onRemove,
}: {
  user: TeamUser
  isSelf: boolean
  isMaster: boolean
  onPatch: (patch: { role?: TeamRole; password?: string }) => Promise<boolean>
  onRemove: () => Promise<boolean>
}) {
  const t = useTranslations('admin.team')
  const [resetting, setResetting] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<boolean>) {
    setBusy(true)
    try {
      return await action()
    } finally {
      setBusy(false)
    }
  }

  return (
    <tr className="border-b border-border/60 last:border-0">
      <td className="px-4 py-3 font-medium text-foreground">
        {user.name}
        {isSelf && <span className="ml-2 text-xs text-texto-suave">(você)</span>}
      </td>
      <td className="px-4 py-3 text-texto-suave">{user.email}</td>
      <td className="px-4 py-3">
        {isMaster && !isSelf ? (
          <NativeSelect
            value={user.role}
            disabled={busy}
            aria-label={`Papel de ${user.name}`}
            onChange={(e) => void run(() => onPatch({ role: e.target.value as TeamRole }))}
            className="h-8 w-36 text-sm"
          >
            <option value="master">{t('roles.master')}</option>
            <option value="gerente">{t('roles.gerente')}</option>
            <option value="caixa">{t('roles.caixa')}</option>
          </NativeSelect>
        ) : (
          <Badge variant={user.role === 'master' ? 'dourado' : 'neutral'}>
            <ShieldCheck className="size-3" /> {ROLE_LABELS[user.role]}
          </Badge>
        )}
      </td>
      {isMaster && (
        <td className="px-4 py-3">
          <span className="flex items-center justify-end gap-1">
            {busy && <LoaderCircle className="size-4 animate-spin text-texto-suave" />}
            {!isSelf && (
              <>
                {resetting ? (
                  <span className="flex items-center gap-2">
                    <Input
                      name="new-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder={t('row.newPassword')}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-8 w-44 text-sm"
                      autoFocus
                    />
                    <Button
                      size="sm"
                      disabled={busy || password.length < 8}
                      onClick={() =>
                        void run(async () => {
                          const ok = await onPatch({ password })
                          if (ok) {
                            setResetting(false)
                            setPassword('')
                          }
                          return ok
                        })
                      }
                    >
                      {t('row.save')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setResetting(false)
                        setPassword('')
                      }}
                    >
                      {t('row.cancel')}
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setResetting(true)}
                    aria-label={`Redefinir senha de ${user.name}`}
                  >
                    <KeyRound className="size-3.5" />
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Remover ${user.name} da equipe?`)) {
                      void run(onRemove)
                    }
                  }}
                  aria-label={`Remover ${user.name}`}
                >
                  <Trash2 className="size-3.5 text-destructive" />
                </Button>
              </>
            )}
          </span>
        </td>
      )}
    </tr>
  )
}
