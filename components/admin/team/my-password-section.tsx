import { useState } from 'react'
import { KeyRound, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
    <section className="rounded-xl border border-border bg-background p-6">
      <h2 className="mb-4 flex items-center gap-2 font-heading text-lg text-foreground">
        <KeyRound className="size-5 text-bordo" /> Minha senha
      </h2>
      <form onSubmit={handleSubmit} className="grid items-end gap-4 md:grid-cols-3">
        <div>
          <Label htmlFor="current-password">Senha atual</Label>
          <Input
            id="current-password"
            name="current-password"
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
            name="new-password"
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
