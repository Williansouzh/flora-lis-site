import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { CircleHelp } from 'lucide-react'
import { apiFetch, ApiError, type ApiV1RequestPath } from '@/lib/api/client'
import { tenantRepository } from '@/lib/repositories'
import { AdminPageHeader } from '@/components/admin/admin-page-header'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'
import { ShippingManager } from '@/components/admin/shipping-manager'
import type { ShippingConnection, ShippingSettingsResponse } from '@/types/shipping'

export const dynamic = 'force-dynamic'

const NOT_CONNECTED: ShippingConnection = {
  configured: false,
  connected: false,
  status: '',
  environment: '',
  connectedAt: null,
  accessExpiresAt: null,
  refreshExpiresAt: null,
}

type Loaded =
  | { kind: 'ok'; settings: ShippingSettingsResponse; connection: ShippingConnection }
  | { kind: 'forbidden' }
  | { kind: 'failed' }

/** A API recusa as rotas de frete fora do plano (403): a tela mostra o convite, não um erro. */
async function load(): Promise<Loaded> {
  try {
    const [settings, connection] = await Promise.all([
      apiFetch<ShippingSettingsResponse>('/shipping/settings' as ApiV1RequestPath, { auth: 'admin' }),
      apiFetch<ShippingConnection>('/shipping/connection' as ApiV1RequestPath, { auth: 'admin' }),
    ])
    return { kind: 'ok', settings, connection }
  } catch (err) {
    return err instanceof ApiError && err.status === 403 ? { kind: 'forbidden' } : { kind: 'failed' }
  }
}

/** Frete nacional (Melhor Envio): conexão da conta e configuração. Plano Profissional em diante. */
export default async function ShippingPage() {
  const t = await getTranslations('admin.shipping')
  const access = await tenantRepository.me()
  if (access.limits.allowShipping === false) {
    return <PlanUpgradeRequired feature={t('title')} plan={access.planLabel} />
  }

  const loaded = await load()
  if (loaded.kind === 'forbidden') {
    return <PlanUpgradeRequired feature={t('title')} plan={access.planLabel} />
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        action={
          <Link href="/admin/ajuda/frete" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-vinho outline-none hover:underline focus-visible:ring-2 focus-visible:ring-vinho/40 max-sm:justify-start">
            <CircleHelp className="size-4" /> {t('helpLink')}
          </Link>
        }
      />
      {loaded.kind === 'ok' ? (
        <ShippingManager initialSettings={loaded.settings} initialConnection={loaded.connection} />
      ) : (
        <ShippingManager initialSettings={null} initialConnection={NOT_CONNECTED} loadFailed />
      )}
    </div>
  )
}
