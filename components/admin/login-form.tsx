'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { LoaderCircle } from 'lucide-react'
import { loginAction, verifyOtpAction, type LoginState, type OtpState } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" size="lg" disabled={pending} className="w-full">
      {pending && <LoaderCircle className="size-4 animate-spin" />}
      {label}
    </Button>
  )
}

function OtpForm({ pendingToken }: { pendingToken: string }) {
  const initial: OtpState = { pendingToken }
  const [state, formAction] = useActionState<OtpState, FormData>(verifyOtpAction, initial)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="pendingToken" value={state.pendingToken} />
      <p className="text-sm text-texto-suave">
        Enviamos um código de 6 dígitos para o e-mail do administrador. Insira-o abaixo.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="code">Código de verificação</Label>
        <Input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          required
          className="text-center text-xl tracking-[0.5em]"
        />
      </div>

      {state.error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <SubmitButton label="Verificar código" />
    </form>
  )
}

export function LoginForm() {
  const [state, formAction] = useActionState<LoginState, FormData>(loginAction, {})

  if (state.pendingToken) {
    return <OtpForm pendingToken={state.pendingToken} />
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>

      {state.error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <SubmitButton label="Entrar" />

      <Link
        href="/admin/recuperar-senha"
        className="text-center text-sm text-texto-suave underline-offset-2 hover:text-vinho hover:underline"
      >
        Esqueci minha senha
      </Link>
    </form>
  )
}
