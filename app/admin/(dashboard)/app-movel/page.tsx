import QRCode from 'qrcode'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { AdminPageHeader } from '@/components/admin/admin-page-header'
import { AppPairingCard } from '@/components/admin/app-pairing-card'
import { buttonVariants } from '@/components/ui/button'
import { APP_DOWNLOAD_URL } from '@/lib/app-download'
import { MOBILE_APP_PAIRING_KEYS, type MobileAppPairingLabels } from '@/lib/i18n/mobile-app-labels'
import { PLATFORM_NAME } from '@/lib/platform-host'
import { tenantRepository } from '@/lib/repositories'
import { getCurrentSession } from '@/lib/services/auth.service'

export const dynamic = 'force-dynamic'

export default async function MobileAppPage() {
  const session = await getCurrentSession()
  if (!session) redirect('/admin/login')

  const t = await getTranslations('admin.mobileApp')
  const labels = Object.fromEntries(
    MOBILE_APP_PAIRING_KEYS.map((key) => [key, t(key, { time: '{time}' })]),
  ) as MobileAppPairingLabels
  // O superadmin não pertence a uma loja: a API recusa o QR com mensagem clara.
  const tenant = session.role === 'superadmin' ? null : await tenantRepository.me()
  const downloadQr = await QRCode.toDataURL(APP_DOWNLOAD_URL, { width: 280, margin: 1 })

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <AdminPageHeader title={t('title')} description={t('description')} />

      <div className="grid gap-6 md:grid-cols-2">
        <AppPairingCard storeName={tenant?.name ?? PLATFORM_NAME} labels={labels} />

        <section className="rounded-xl border border-border bg-background p-6">
          <h2 className="font-semibold text-bordo">{t('downloadTitle')}</h2>
          <p className="mt-3 text-sm text-texto-suave">{t('downloadHint')}</p>
          <div className="mt-6 flex flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL gerada no servidor */}
            <img src={downloadQr} alt={t('downloadAlt')} width={200} height={200} className="rounded-lg" />
            <a href={APP_DOWNLOAD_URL} className={buttonVariants({ variant: 'outline' })}>
              {t('downloadButton')}
            </a>
          </div>
          <p className="mt-6 text-xs leading-5 text-texto-suave">{t('downloadNote')}</p>
          <p className="mt-2 text-xs leading-5 text-texto-suave">{t('logoutNote')}</p>
        </section>
      </div>
    </div>
  )
}
