'use client'

import { useState } from 'react'
import { Check, Copy, Globe, LoaderCircle, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import type { DomainInstructions } from '@/lib/repositories/tenant.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'

/** Linha de registro DNS com botão de copiar — o valor precisa ir exato. */
function DnsRow({
  type,
  name,
  value,
}: {
  type: string
  name: string
  value: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="grid gap-2 border border-border bg-card p-4 sm:grid-cols-[6rem_1fr_auto] sm:items-center">
      <span className="text-xs font-medium uppercase tracking-wider text-texto-suave">
        {type}
      </span>
      <div className="min-w-0">
        <p className="truncate font-mono text-xs text-texto-suave">{name}</p>
        <p className="truncate font-mono text-sm text-foreground">{value}</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={copy}>
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? 'Copiado' : 'Copiar'}
      </Button>
    </div>
  )
}

/**
 * Domínio próprio da loja. O fluxo tem duas etapas de propósito: reivindicar
 * (gera o TXT) e verificar (consulta o DNS). O domínio só passa a atender
 * tráfego depois da verificação — é o que impede alguém de reivindicar um
 * domínio de terceiros.
 */
export function DomainManager({
  initial,
  allowed,
}: {
  initial: DomainInstructions
  /** Plano permite domínio próprio (inclui teste gratuito). */
  allowed: boolean
}) {
  const [state, setState] = useState(initial)
  const [domain, setDomain] = useState(initial.domain ?? '')
  const [busy, setBusy] = useState<'request' | 'verify' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const verified = state.status === 'verified' && Boolean(state.domain)

  async function call(
    action: 'request' | 'verify' | 'remove',
    fn: () => Promise<Response>,
  ) {
    setBusy(action)
    setError(null)
    setOk(null)
    try {
      const res = await fn()
      if (res.status === 204) {
        setState({ domain: null })
        setDomain('')
        setOk('Domínio removido.')
        return
      }
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível concluir.')
      setState(data)
      setOk(
        action === 'verify'
          ? 'Domínio verificado! O certificado é emitido em até algumas horas.'
          : 'Domínio registrado. Configure o DNS abaixo e clique em Verificar.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setBusy(null)
    }
  }

  if (!allowed) {
    return (
      <section className="border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 font-heading text-xl text-foreground">
          <Globe className="size-5 text-dourado" /> Domínio próprio
        </h2>
        <p className="mt-2 text-sm text-texto-suave">
          Usar o endereço da sua floricultura (ex.:{' '}
          <span className="font-mono">minhaflora.com.br</span>) é um recurso do
          plano Profissional.
        </p>
      </section>
    )
  }

  return (
    <section className="border border-border bg-card p-6">
      <h2 className="flex items-center gap-2 font-heading text-xl text-foreground">
        <Globe className="size-5 text-dourado" /> Domínio próprio
      </h2>

      {verified ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-green-600/30 bg-green-50 p-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-green-800">
              <Check className="size-4" /> {state.domain} está ativo
            </p>
            <p className="mt-1 text-xs text-green-700">
              Sua loja atende neste endereço com certificado de segurança.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={() => {
              if (!window.confirm('Remover o domínio próprio da loja?')) return
              void call('remove', () =>
                adminFetch('/api/admin/domain', { method: 'DELETE' }),
              )
            }}
          >
            <Trash2 className="size-3.5" /> Remover
          </Button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-texto-suave">
            Informe o endereço da sua loja. Você vai publicar dois registros no
            painel do seu provedor de domínio para provar que ele é seu.
          </p>

          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void call('request', () =>
                adminFetch('/api/admin/domain', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ domain }),
                }),
              )
            }}
          >
            <div className="min-w-[16rem] flex-1">
              <FormField id="domain" label="Endereço">
                <Input
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="www.minhaflora.com.br"
                  autoComplete="off"
                />
              </FormField>
            </div>
            <Button type="submit" disabled={busy !== null || !domain.trim()}>
              {busy === 'request' && (
                <LoaderCircle className="size-4 animate-spin" />
              )}
              {state.domain ? 'Trocar domínio' : 'Continuar'}
            </Button>
          </form>
        </>
      )}

      {state.txt && state.cname && !verified && (
        <div className="mt-6">
          <h3 className="text-sm font-medium text-foreground">
            Crie estes dois registros no seu provedor de domínio
          </h3>
          <div className="mt-3 flex flex-col gap-2">
            <DnsRow type="TXT" name={state.txt.name} value={state.txt.value} />
            <DnsRow
              type="CNAME"
              name={state.cname.name}
              value={state.cname.value}
            />
          </div>
          <p className="mt-3 text-xs text-texto-suave">
            O DNS pode levar de alguns minutos a algumas horas para propagar.
            Clique em verificar quando terminar — pode tentar quantas vezes
            precisar.
          </p>
          <Button
            type="button"
            className="mt-4"
            disabled={busy !== null}
            onClick={() =>
              void call('verify', () =>
                adminFetch('/api/admin/domain/verify', { method: 'POST' }),
              )
            }
          >
            {busy === 'verify' && <LoaderCircle className="size-4 animate-spin" />}
            Verificar agora
          </Button>
        </div>
      )}

      {error && (
        <p className="mt-4 border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {ok && !error && (
        <p className="mt-4 text-sm text-green-700">{ok}</p>
      )}
    </section>
  )
}
