'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Gem, LoaderCircle, Sprout, Store } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  STORE_PERSONALITIES,
  STORE_PERSONALITY_LABELS,
  type StorePersonality,
} from '@/types/settings'

/** "Jardim da Maria" → "jardim-da-maria". */
function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

type PlanChoice = 'free' | 'pro'

/** Evento disparado pelos cards de preço da landing para pré-selecionar o plano. */
export const PLAN_SELECT_EVENT = 'flora:select-plan'

interface FormState {
  storeName: string
  slug: string
  slugTouched: boolean
  adminName: string
  email: string
  password: string
  personality: StorePersonality | null
}

const EMPTY: FormState = {
  storeName: '',
  slug: '',
  slugTouched: false,
  adminName: '',
  email: '',
  password: '',
  personality: null,
}

interface StoreSignupFormProps {
  platformDomain: string
  proPlanPrice: number
  /** Teto de produtos do plano Grátis (exibição). */
  freeMaxProducts: number
}

/**
 * Cadastro de nova floricultura com escolha de plano. A loja é sempre criada
 * no plano Grátis; quem escolhe o Profissional é direcionado ao painel para
 * concluir a assinatura (o checkout do MP exige o admin autenticado na loja).
 */
export function StoreSignupForm({
  platformDomain,
  proPlanPrice,
  freeMaxProducts,
}: StoreSignupFormProps) {
  const [form, setForm] = useState<FormState>(EMPTY)
  const [plan, setPlan] = useState<PlanChoice>('free')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdSlug, setCreatedSlug] = useState<string | null>(null)

  // Os cards de preço da landing pré-selecionam o plano via CustomEvent.
  useEffect(() => {
    function onSelect(e: Event) {
      const detail = (e as CustomEvent<PlanChoice>).detail
      if (detail === 'free' || detail === 'pro') setPlan(detail)
    }
    window.addEventListener(PLAN_SELECT_EVENT, onSelect)
    return () => window.removeEventListener(PLAN_SELECT_EVENT, onSelect)
  }, [])

  const referralCode = useRef('')
  useEffect(() => {
    referralCode.current = new URLSearchParams(window.location.search).get('ref') ?? ''
  }, [])

  function patch(patchValues: Partial<FormState>) {
    setForm((f) => ({ ...f, ...patchValues }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: form.storeName.trim(),
          slug: form.slug,
          adminName: form.adminName.trim(),
          email: form.email.trim(),
          password: form.password,
          ...(form.personality ? { personality: form.personality } : {}),
          ...(referralCode.current ? { referralCode: referralCode.current } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error ?? 'Não foi possível criar a loja.')
      }
      setCreatedSlug(data.tenant.slug)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setLoading(false)
    }
  }

  if (createdSlug) {
    const storeUrl = `https://${createdSlug}.${platformDomain}`
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto size-12 text-green-600" />
        <h2 className="mt-4 font-heading text-2xl text-vinho">Loja criada! 🌸</h2>
        <p className="mt-2 text-sm text-texto-suave">
          Sua floricultura já está no ar em:
        </p>
        <a
          href={storeUrl}
          className="mt-1 block font-medium text-vinho underline underline-offset-4"
        >
          {createdSlug}.{platformDomain}
        </a>
        {plan === 'pro' ? (
          <p className="mt-4 text-sm text-texto-suave">
            Para ativar o <strong>plano Profissional</strong>, entre no painel
            com seu email e senha e conclua a assinatura na página{' '}
            <strong>Plano</strong> — leva menos de um minuto.
          </p>
        ) : (
          <p className="mt-4 text-sm text-texto-suave">
            Acesse o painel administrativo com o email e a senha cadastrados
            para configurar cores, produtos e formas de entrega.
          </p>
        )}
        <Button asChild className="mt-6">
          <a href={plan === 'pro' ? `${storeUrl}/admin/plano` : `${storeUrl}/admin/login`}>
            {plan === 'pro' ? 'Entrar e ativar o Profissional' : 'Ir para o painel'}
          </a>
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-border bg-card p-8"
    >
      <div className="flex items-center gap-2">
        <Store className="size-5 text-vinho" />
        <h2 className="font-heading text-xl text-vinho">Criar minha loja</h2>
      </div>

      {/* ─── Plano ─── */}
      <div>
        <Label>Plano</Label>
        <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Plano">
          <button
            type="button"
            role="radio"
            aria-checked={plan === 'free'}
            onClick={() => setPlan('free')}
            className={cn(
              'flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors',
              plan === 'free'
                ? 'border-vinho bg-rosa-suave/50'
                : 'border-border hover:border-vinho/50',
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <Sprout className="size-4 text-green-600" /> Grátis
            </span>
            <span className="text-xs text-texto-suave">
              R$ 0/mês · até {freeMaxProducts} produtos
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={plan === 'pro'}
            onClick={() => setPlan('pro')}
            className={cn(
              'flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors',
              plan === 'pro'
                ? 'border-vinho bg-rosa-suave/50'
                : 'border-border hover:border-vinho/50',
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <Gem className="size-4 text-dourado" /> Profissional
            </span>
            <span className="text-xs text-texto-suave">
              {formatCurrency(proPlanPrice)}/mês · tudo ilimitado
            </span>
          </button>
        </div>
        {plan === 'pro' && (
          <p className="mt-1.5 text-xs text-texto-suave">
            A loja é criada agora e a assinatura é concluída no painel — nada é
            cobrado neste passo.
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="storeName">Nome da floricultura</Label>
        <Input
          id="storeName"
          value={form.storeName}
          onChange={(e) =>
            patch({
              storeName: e.target.value,
              ...(form.slugTouched ? {} : { slug: suggestSlug(e.target.value) }),
            })
          }
          placeholder="Jardim Secreto"
          required
          minLength={2}
          maxLength={80}
        />
      </div>

      <div>
        <Label htmlFor="slug">Endereço da loja</Label>
        <div className="flex items-center gap-2">
          <Input
            id="slug"
            value={form.slug}
            onChange={(e) =>
              patch({ slug: suggestSlug(e.target.value), slugTouched: true })
            }
            placeholder="jardim-secreto"
            required
            className="flex-1"
          />
          <span className="text-sm text-texto-suave">.{platformDomain}</span>
        </div>
      </div>

      <div>
        <Label>Estilo da sua loja (opcional)</Label>
        <p className="mb-1.5 text-xs text-texto-suave">
          Já começamos a deixar sua loja com a sua cara — dá para ajustar tudo depois.
        </p>
        <div className="flex flex-wrap gap-2">
          {STORE_PERSONALITIES.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={form.personality === p}
              onClick={() =>
                patch({ personality: form.personality === p ? null : p })
              }
              className={cn(
                'rounded-full border px-3 py-1 text-xs transition-colors',
                form.personality === p
                  ? 'border-vinho bg-rosa-suave/50 text-vinho'
                  : 'border-border text-texto-suave hover:border-vinho/50',
              )}
            >
              {STORE_PERSONALITY_LABELS[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-border pt-4">
        <h3 className="mb-3 text-sm font-medium text-foreground">Seus dados de acesso</h3>
        <div className="space-y-4">
          <div>
            <Label htmlFor="adminName">Seu nome</Label>
            <Input
              id="adminName"
              name="name"
              autoComplete="name"
              value={form.adminName}
              onChange={(e) => patch({ adminName: e.target.value })}
              required
              minLength={2}
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => patch({ email: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="password">Senha (mínimo 8 caracteres)</Label>
            <Input
              id="password"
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
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={loading} className="w-full">
        {loading && <LoaderCircle className="size-4 animate-spin" />}
        {plan === 'pro' ? 'Criar loja e ativar o Profissional' : 'Criar minha loja grátis'}
      </Button>
      <p className="text-center text-xs text-texto-suave">
        Sem cartão de crédito para começar. Cancele quando quiser.
      </p>
    </form>
  )
}
