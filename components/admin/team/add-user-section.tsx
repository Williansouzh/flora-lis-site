import { useState } from 'react'
import { LoaderCircle, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import type { TeamRole } from '@/lib/repositories/team.repository.api'
import { useTranslations } from 'next-intl'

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
  const t = useTranslations('admin.team')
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
    <FormSection
      title={t('add.title')}
      action={<UserPlus className="size-5 text-bordo" />}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormGrid>
          <FormGridItem span={4}>
            <FormField id="new-name" label={t('add.name')} required>
              <Input
                name="name"
                autoComplete="name"
                value={form.name}
                onChange={(e) => patch({ name: e.target.value })}
                required
                minLength={2}
                maxLength={80}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="new-email" label={t('add.email')} required>
              <Input
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => patch({ email: e.target.value })}
                required
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="new-password" label={t('add.password')} required>
              <Input
                name="password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => patch({ password: e.target.value })}
                required
                minLength={8}
                maxLength={72}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="new-role" label={t('add.role')} required>
              <NativeSelect
                value={form.role}
                onChange={(e) => patch({ role: e.target.value as TeamRole })}
              >
                <option value="gerente">{t('roles.gerente')}</option>
                <option value="master">{t('roles.master')}</option>
                <option value="caixa">{t('roles.caixa')}</option>
              </NativeSelect>
            </FormField>
          </FormGridItem>
        </FormGrid>
        <div>
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            Adicionar usuário
          </Button>
          <p className="mt-2 text-xs text-texto-suave">
            <strong>{t('roles.gerente')}</strong> opera a loja (produtos, pedidos, estoque).{' '}
            <strong>{t('roles.master')}</strong> também gerencia equipe, plano e domínio.
          </p>
        </div>
      </form>
    </FormSection>
  )
}
