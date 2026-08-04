import { useState } from 'react'
import { KeyRound, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { adminFetch } from '@/lib/api/admin-fetch'

/** Troca da própria senha — disponível para qualquer papel do painel. */
export function MyPasswordSection() {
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
    <FormSection title="Minha senha" action={<KeyRound className="size-5 text-bordo" />}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormGrid>
          <FormGridItem span={4}>
            <FormField id="current-password" label="Senha atual" required>
              <Input
                name="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="new-my-password" label="Nova senha" required helper="Mínimo de 8 caracteres.">
              <Input
                name="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <div className="flex items-end">
              <Button type="submit" disabled={busy}>
                {busy && <LoaderCircle className="size-4 animate-spin" />}
                Trocar senha
              </Button>
            </div>
          </FormGridItem>
        </FormGrid>
      </form>
      {feedback && (
        <p
          role={feedback.ok ? 'status' : 'alert'}
          className={`mt-3 text-sm ${feedback.ok ? 'text-green-700' : 'text-destructive'}`}
        >
          {feedback.text}
        </p>
      )}
    </FormSection>
  )
}
