'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'

/** Etapa 1: pede o email e dispara o link de redefinição. */
function RequestForm() {
  const ts = useTranslations('admin.auth')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? ts('sendFailed'))
      }
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-10 text-green-600" />
        <p className="mt-4 text-sm text-texto-suave">{ts('ifAccountExists')}<strong>{email}</strong>, você receberá um
          email com o link de redefinição em instantes. O link vale por 30
          minutos.
        </p>
        <Link
          href="/admin/login"
          className="mt-6 inline-block text-sm text-vinho underline underline-offset-2"
        >{ts('backToLogin')}</Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-sm text-texto-suave">
        Informe o email do seu acesso e enviaremos um link para criar uma nova
        senha.
      </p>
      <FormField id="email" label={ts('email')} required>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          required
        />
      </FormField>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={loading} className="w-full">
        {loading && <LoaderCircle className="size-4 animate-spin" />}
        Enviar link de redefinição
      </Button>
      <Link
        href="/admin/login"
        className="text-center text-sm text-texto-suave underline-offset-2 hover:text-vinho hover:underline"
      >{ts('backToLogin')}</Link>
    </form>
  )
}

/** Etapa 2 (com ?token=): define a nova senha. */
function ResetForm({ token }: { token: string }) {
  const ts = useTranslations('admin.auth')
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) {
      setError('As senhas não conferem.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? ts('resetFailed'))
      }
      router.push('/admin/login?reset=ok')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-sm text-texto-suave">{ts('chooseNew')}</p>
      <FormField id="password" label={ts('newPassword')} required helper={ts('newPasswordHint')}>
        <Input
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          required
        />
      </FormField>
      <FormField id="confirm" label={ts('confirmPassword')} required>
        <Input
          name="password-confirmation"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          required
        />
      </FormField>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={loading} className="w-full">
        {loading && <LoaderCircle className="size-4 animate-spin" />}
        Salvar nova senha
      </Button>
    </form>
  )
}

export function PasswordRecoveryForm({ token }: { token?: string }) {
  const ts = useTranslations('admin.auth')
  return token ? <ResetForm token={token} /> : <RequestForm />
}
