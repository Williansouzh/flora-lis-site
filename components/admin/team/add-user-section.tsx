import { useState } from 'react'
import { LoaderCircle, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import type { TeamRole } from '@/lib/repositories/team.repository.api'

export interface NewUserForm {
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

/** Formulário de convite: cria um usuário do painel (somente master). */
export function AddUserSection({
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
            name="name"
            autoComplete="name"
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
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => patch({ email: e.target.value })}
            required
          />
        </div>
        <div>
          <Label htmlFor="new-password">Senha inicial</Label>
          <Input
            id="new-password"
            name="password"
            type="password"
            autoComplete="new-password"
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
            <option value="caixa">Caixa (balcão)</option>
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
