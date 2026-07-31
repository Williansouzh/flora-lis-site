'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function LoginForm() {
  const [pendingToken, setPendingToken] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const endpoint = pendingToken ? '/api/admin/verify-otp' : '/api/admin/login'
    const body = pendingToken
      ? { pendingToken, code: String(form.get('code') ?? '') }
      : { email: String(form.get('email') ?? ''), password: String(form.get('password') ?? '') }
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await response.json().catch(() => null) as { error?: string; pendingToken?: string; redirectTo?: string } | null
      if (result?.redirectTo) {
        window.location.assign(result.redirectTo)
        return
      }
      if (!response.ok) throw new Error(result?.error ?? 'Não foi possível entrar.')
      if (result?.pendingToken) setPendingToken(result.pendingToken)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Erro inesperado.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {pendingToken ? (
        <>
          <p className="text-sm text-texto-suave">Enviamos um código de 6 dígitos para o e-mail do administrador.</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="code">Código de verificação</Label>
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className="text-center text-xl tracking-[0.5em]" />
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Senha</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
        </>
      )}
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" disabled={loading} className="w-full">
        {loading && <LoaderCircle className="size-4 animate-spin" />}
        {pendingToken ? 'Verificar código' : 'Entrar'}
      </Button>
      {!pendingToken && <Link href="/admin/recuperar-senha" className="text-center text-sm text-texto-suave underline-offset-2 hover:text-vinho hover:underline">Esqueci minha senha</Link>}
    </form>
  )
}
