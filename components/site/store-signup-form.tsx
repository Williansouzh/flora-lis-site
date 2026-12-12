'use client'

import { useEffect, useRef, useState } from 'react'
import type { Labels } from '@/lib/i18n/server-labels'
import type { SignupLabels } from '@/lib/i18n/signup-labels'
import { CheckCircle2, LoaderCircle, Store } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
/*
 * Importado do módulo estreito, e NÃO de `@/types/settings`: este formulário é
 * client component numa rota pública, e puxar o módulo de settings inteiro
 * levava junto todos os rótulos do painel para o bundle da vitrine.
 */
import {
  STORE_PERSONALITIES,
  type StorePersonality,
} from '@/types/store-personality'
import type { TenantPlan } from '@/lib/repositories/tenant.repository.api'
import { isLocalHost, storeOriginFor } from '@/lib/platform-host'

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

type PlanChoice = TenantPlan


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
  /** Host da página de cadastro; preserva `*.localhost:porta` no ambiente local. */
  requestHost: string
  /**
   * Rótulos de personalidade resolvidos no SERVIDOR. Este formulário é client
   * e vive na vitrine — um hook de i18n aqui traria o runtime ICU de volta ao
   * bundle público (ver `lib/i18n/server-labels`).
   */
  personalityLabels: Labels<StorePersonality>
  /** Idem para os textos do formulário — ver `SignupLabels`. */
  labels: SignupLabels
  /** Plano vindo de `/cadastro?plano=…` (os planos da home e de /precos). */
  initialPlan?: TenantPlan
}

/**
 * Cadastro de nova floricultura com escolha de plano. A loja é sempre criada
 * no plano Grátis; quem escolhe o Profissional é direcionado ao painel para
 * concluir a assinatura (o checkout do MP exige o admin autenticado na loja).
 */
export function StoreSignupForm({
  platformDomain,
  requestHost,
  personalityLabels,
  labels,
  initialPlan = 'free',
}: StoreSignupFormProps) {
  const [form, setForm] = useState<FormState>(EMPTY)
  const [plan, setPlan] = useState<PlanChoice>(initialPlan)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdSlug, setCreatedSlug] = useState<string | null>(null)
  const localAddress = isLocalHost(requestHost)
    ? storeOriginFor('sua-loja', requestHost)
    : null
  const addressSuffix = localAddress
    ? new URL(localAddress).host.slice('sua-loja'.length)
    : `.${platformDomain}`

  const referralCode = useRef('')
  useEffect(() => {
    referralCode.current =
      new URLSearchParams(window.location.search).get('ref') ?? ''
  }, [])

  function patch(patchValues: Partial<FormState>) {
    setForm((f) => ({ ...f, ...patchValues }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    // Navegando para o painel: o botão continua travado até a página trocar.
    let redirecting = false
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
          ...(referralCode.current
            ? { referralCode: referralCode.current }
            : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error ?? labels.failed)
      }
      const slug: string = data.tenant.slug
      /*
       * Login automático: se a API devolveu o código, leva direto ao assistente
       * de primeiro acesso, já logado, no endereço da loja. Em ambiente local o
       * endereço da loja vem de `storeOriginFor`, como na tela de sucesso.
       */
      if (typeof data.loginCode === 'string' && data.loginCode) {
        const origin = localAddress
          ? (storeOriginFor(slug, requestHost) ?? localAddress)
          : `https://${slug}.${platformDomain}`
        redirecting = true
        // Outro host (a loja), não rota do Next: navegação de documento completa.
        const target = new URL('/admin/primeiro-acesso', origin)
        target.hash = `g=${encodeURIComponent(data.loginCode)}`
        window.location.assign(target.href)
        return
      }
      setCreatedSlug(slug)
    } catch (err) {
      setError(err instanceof Error ? err.message : labels.unexpected)
    } finally {
      if (!redirecting) setLoading(false)
    }
  }

  if (createdSlug) {
    const storeUrl = localAddress
      ? (storeOriginFor(createdSlug, requestHost) ?? localAddress)
      : `https://${createdSlug}.${platformDomain}`
    const storeHost = new URL(storeUrl).host
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto size-12 text-green-600" />
        <h2 className="mt-4 font-heading text-2xl text-vinho">
          {labels.created}
        </h2>
        <p className="mt-2 text-sm text-texto-suave">{labels.createdOnline}</p>
        {/*
          Texto, não link: a loja nasce em RASCUNHO e, sem login, o endereço mostra
          "em preparação". O caminho é o botão abaixo (login → painel → publicar).
        */}
        <p className="mt-1 font-medium text-vinho">{storeHost}</p>
        {plan !== 'free' ? (
          <p className="mt-4 text-sm text-texto-suave">{labels.activateHint}</p>
        ) : (
          <p className="mt-4 text-sm text-texto-suave">{labels.freeHelp}</p>
        )}
        <Button asChild className="mt-6">
          <a
            href={
              plan !== 'free'
                ? `${storeUrl}/admin/plano?plan=${plan}`
                : `${storeUrl}/admin/login`
            }
          >
            {plan !== 'free' ? labels.goActivate : labels.goPanel}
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
        <h2 className="font-heading text-xl text-vinho">{labels.title}</h2>
      </div>

      {/* ─── Plano ─── */}
      <div>
        <Label>{labels.plan}</Label>
        <div
          className="mt-1 grid grid-cols-2 gap-2"
          role="radiogroup"
          aria-label={labels.plan}
        >
          {/* Nome e linha de apoio chegam prontos — ver `SignupLabels`. */}
          {(['free', 'essential', 'pro', 'complete'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={plan === value}
              onClick={() => setPlan(value)}
              className={cn(
                'flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors',
                plan === value
                  ? 'border-vinho bg-rosa-suave/50'
                  : 'border-border hover:border-vinho/50',
              )}
            >
              <span className="text-sm font-medium text-foreground">
                {labels.planNames[value]}
              </span>
              <span className="text-xs text-texto-suave">
                {labels.planHints[value]}
              </span>
            </button>
          ))}
        </div>
        {plan !== 'free' && (
          <p className="mt-1.5 text-xs text-texto-suave">
            A loja é criada agora e a assinatura é concluída no painel — nada é
            cobrado neste passo.
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="storeName">{labels.storeName}</Label>
        <Input
          id="storeName"
          value={form.storeName}
          onChange={(e) =>
            patch({
              storeName: e.target.value,
              ...(form.slugTouched
                ? {}
                : { slug: suggestSlug(e.target.value) }),
            })
          }
          placeholder={labels.storeNamePlaceholder}
          required
          minLength={2}
          maxLength={80}
        />
      </div>

      <div>
        <Label htmlFor="slug">{labels.address}</Label>
        <div className="flex items-center gap-2">
          <Input
            id="slug"
            value={form.slug}
            onChange={(e) =>
              patch({ slug: suggestSlug(e.target.value), slugTouched: true })
            }
            placeholder={labels.addressPlaceholder}
            required
            className="min-w-0 flex-1"
          />
          <span className="shrink-0 text-xs text-texto-suave sm:text-sm">{addressSuffix}</span>
        </div>
      </div>

      <div>
        <Label>{labels.style}</Label>
        <p className="mb-1.5 text-xs text-texto-suave">
          Já começamos a deixar sua loja com a sua cara — dá para ajustar tudo
          depois.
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
              {personalityLabels[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-border pt-4">
        <h3 className="mb-3 text-sm font-medium text-foreground">
          {labels.credentials}
        </h3>
        <div className="space-y-4">
          <div>
            <Label htmlFor="adminName">{labels.name}</Label>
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
            <Label htmlFor="email">{labels.email}</Label>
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
            <Label htmlFor="password">{labels.password}</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => patch({ password: e.target.value })}
              required
              minLength={12}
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
        {plan !== 'free' ? labels.submitPaid : labels.submitFree}
      </Button>
      <p className="text-center text-xs text-texto-suave">
        Sem cartão de crédito para começar. Cancele quando quiser.
      </p>
    </form>
  )
}
