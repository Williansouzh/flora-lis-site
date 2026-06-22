'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { LoaderCircle } from 'lucide-react'
import {
  customerLoginAction,
  customerRegisterAction,
  type AuthFormState,
} from '@/app/(site)/conta/actions'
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

/** Login + cadastro do cliente em abas. */
export function CustomerAuth() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [loginState, loginAction] = useActionState<AuthFormState, FormData>(
    customerLoginAction,
    {},
  )
  const [registerState, registerAction] = useActionState<AuthFormState, FormData>(
    customerRegisterAction,
    {},
  )

  const state = mode === 'login' ? loginState : registerState

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 md:p-8">
      <div className="mb-6 flex rounded-lg bg-background p-1">
        <button
          type="button"
          onClick={() => setMode('login')}
          className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition ${
            mode === 'login' ? 'bg-card text-vinho shadow-sm' : 'text-texto-suave'
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition ${
            mode === 'register' ? 'bg-card text-vinho shadow-sm' : 'text-texto-suave'
          }`}
        >
          Criar conta
        </button>
      </div>

      {mode === 'login' ? (
        <form action={loginAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-email">E-mail</Label>
            <Input id="login-email" name="email" type="email" autoComplete="username" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-password">Senha</Label>
            <Input
              id="login-password"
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
        </form>
      ) : (
        <form action={registerAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reg-name">Nome completo</Label>
            <Input id="reg-name" name="name" autoComplete="name" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reg-email">E-mail</Label>
            <Input id="reg-email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reg-phone">WhatsApp (opcional)</Label>
            <Input id="reg-phone" name="phone" placeholder="(11) 99999-9999" autoComplete="tel" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reg-password">Senha</Label>
            <Input
              id="reg-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
            />
          </div>
          {state.error && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {state.error}
            </p>
          )}
          <SubmitButton label="Criar conta" />
        </form>
      )}

      <p className="mt-4 text-center text-xs text-texto-suave">
        O login é opcional — você pode comprar como visitante. Ter conta facilita
        acompanhar seus pedidos.
      </p>
    </div>
  )
}
