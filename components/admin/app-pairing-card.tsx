'use client'

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { adminFetch } from '@/lib/api/admin-fetch'
import { interpolate } from '@/lib/i18n/interpolate'
import type { MobileAppPairingLabels } from '@/lib/i18n/mobile-app-labels'

interface Pairing {
  qr: string
  expiresAt: number
}

/**
 * O conteúdo do QR, lido pelo app Minhas Lojas. `url` é o domínio aberto
 * agora — é por ele que a API resolve a loja, no app como no painel.
 */
function pairingUri(code: string, storeName: string): string {
  const params = new URLSearchParams({
    v: '1',
    kind: 'floralis',
    name: storeName,
    url: window.location.origin,
    code,
  })
  return `minhaslojas://pair?${params}`
}

/** QR code de uso único que leva a sessão do painel para o app móvel. */
export function AppPairingCard({ storeName, labels }: { storeName: string; labels: MobileAppPairingLabels }) {
  const [pairing, setPairing] = useState<Pairing | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remaining = pairing ? Math.max(0, Math.ceil((pairing.expiresAt - now) / 1000)) : 0
  const expired = pairing !== null && remaining === 0

  useEffect(() => {
    if (!pairing || expired) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [pairing, expired])

  const generate = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await adminFetch('/api/admin/app-pairing', { method: 'POST' })
      const body = (await response.json().catch(() => null)) as
        | { code?: string; expiresAt?: string; error?: string }
        | null
      if (!response.ok || !body?.code || !body.expiresAt) {
        setError(body?.error ?? labels.error)
        return
      }
      const qr = await QRCode.toDataURL(pairingUri(body.code, storeName), {
        width: 320,
        margin: 1,
        errorCorrectionLevel: 'M',
      })
      setNow(Date.now())
      setPairing({ qr, expiresAt: Date.parse(body.expiresAt) })
    } catch {
      setError(labels.error)
    } finally {
      setLoading(false)
    }
  }

  const time = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`

  return (
    <section className="rounded-xl border border-border bg-background p-6">
      <h2 className="font-semibold text-bordo">{labels.pairTitle}</h2>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-texto-suave">
        <li>{labels.stepOpen}</li>
        <li>{labels.stepScan}</li>
        <li>{labels.stepPoint}</li>
      </ol>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-col items-center gap-4">
        {pairing && !expired ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL gerada aqui */}
            <img src={pairing.qr} alt={labels.qrAlt} width={240} height={240} className="rounded-lg" />
            <p className="text-sm text-texto-suave">{interpolate(labels.validFor, { time })}</p>
          </>
        ) : (
          <div className="grid size-[240px] place-items-center rounded-lg border border-dashed border-border text-center text-sm text-texto-suave">
            {expired ? labels.expired : labels.placeholder}
          </div>
        )}
        <Button
          type="button"
          onClick={generate}
          disabled={loading}
          variant={pairing && !expired ? 'outline' : 'default'}
        >
          {loading ? labels.generating : pairing ? labels.regenerate : labels.generate}
        </Button>
      </div>

      <p className="mt-6 text-xs leading-5 text-texto-suave">{labels.warning}</p>
    </section>
  )
}
