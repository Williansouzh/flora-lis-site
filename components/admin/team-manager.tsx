'use client'

import { useState } from 'react'
import useSWR from 'swr'
import {
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import type { TeamRole, TeamUser } from '@/lib/repositories/team.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

const ROLE_LABELS: Record<TeamRole, string> = {
  master: 'Proprietário',
  gerente: 'Gerente',
}

interface NewUserForm {
  name: string
  email: string
  password: string
  role: TeamRole
}

const EMPTY_NEW_USER: NewUserForm = {
  name: '',
  email: '',
  password: '',
  role: 'gerente',
}

/**
 * Página "Equipe": o master gerencia os usuários do painel; todos trocam a
 * própria senha. As invariantes (último master, auto-remoção) são da API —
 * aqui só refletimos os erros.
 */
export function TeamManager({
  currentUserId,
  isMaster,
}: {
  currentUserId: string
  isMaster: boolean
}) {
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
          <h1 className="font-heading text-3xl text-bordo">Equipe</h1>
          <p className="text-texto-suave">
            Quem acessa o painel da sua loja e com qual papel.
          </p>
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
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Papel</th>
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
      <MyPasswordSection />
    </div>
  )
}

function TeamRow({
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
            <option value="master">Proprietário</option>
            <option value="gerente">Gerente</option>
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
                      type="password"
                      placeholder="Nova senha (mín. 8)"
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
                      Salvar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setResetting(false)
                        setPassword('')
                      }}
                    >
                      Cancelar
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

function AddUserSection({
  onCreate,
}: {
  onCreate: (form: NewUserForm) => Promise<boolean>
}) {
  const [form, setForm] = useState<NewUserForm>(EMPTY_NEW_USER)
  const [busy, setBusy] = useState(false)

  function patch(values: Partial<NewUserForm>) {
    setForm((f) => ({ ...f, ...values }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const ok = await onCreate(form)
      if (ok) setForm(EMPTY_NEW_USER)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-background p-6">
      <h2 className="mb-4 flex items-center gap-2 font-heading text-lg text-foreground">
        <UserPlus className="size-5 text-bordo" /> Adicionar à equipe
      </h2>
      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="new-name">Nome</Label>
          <Input
            id="new-name"
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            required
            minLength={2}
            maxLength={80}
          />
        </div>
        <div>
          <Label htmlFor="new-email">Email</Label>
          <Input
            id="new-email"
            type="email"
            value={form.email}
            onChange={(e) => patch({ email: e.target.value })}
            required
          />
        </div>
        <div>
          <Label htmlFor="new-password">Senha inicial</Label>
          <Input
            id="new-password"
            type="password"
            value={form.password}
            onChange={(e) => patch({ password: e.target.value })}
            required
            minLength={8}
            maxLength={72}
          />
        </div>
        <div>
          <Label htmlFor="new-role">Papel</Label>
          <NativeSelect
            id="new-role"
            value={form.role}
            onChange={(e) => patch({ role: e.target.value as TeamRole })}
          >
            <option value="gerente">Gerente</option>
            <option value="master">Proprietário</option>
          </NativeSelect>
        </div>
        <div className="md:col-span-2 lg:col-span-4">
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            Adicionar usuário
          </Button>
          <p className="mt-2 text-xs text-texto-suave">
            <strong>Gerente</strong> opera a loja (produtos, pedidos, estoque).{' '}
            <strong>Proprietário</strong> também gerencia equipe, plano e domínio.
          </p>
        </div>
      </form>
    </section>
  )
}

function MyPasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFeedback(null)
    try {
      const res = await adminFetch('/api/admin/team/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setFeedback({ ok: false, text: body.error ?? 'Erro ao trocar a senha.' })
        return
      }
      setFeedback({ ok: true, text: 'Senha alterada com sucesso.' })
      setCurrentPassword('')
      setNewPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-background p-6">
      <h2 className="mb-4 flex items-center gap-2 font-heading text-lg text-foreground">
        <KeyRound className="size-5 text-bordo" /> Minha senha
      </h2>
      <form onSubmit={handleSubmit} className="grid items-end gap-4 md:grid-cols-3">
        <div>
          <Label htmlFor="current-password">Senha atual</Label>
          <Input
            id="current-password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <div>
          <Label htmlFor="new-my-password">Nova senha (mín. 8)</Label>
          <Input
            id="new-my-password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
          />
        </div>
        <div>
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            Trocar senha
          </Button>
        </div>
      </form>
      {feedback && (
        <p
          role={feedback.ok ? 'status' : 'alert'}
          className={`mt-3 text-sm ${feedback.ok ? 'text-green-700' : 'text-destructive'}`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  )
}
