import { headers } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { Gift, Store, Users } from 'lucide-react'
import { tenantRepository } from '@/lib/repositories'

export default async function ReferralsPage() {
  const tp = await getTranslations('admin.shell.pages.referrals')
  const tenant = await tenantRepository.me()
  const h = await headers()
  const platformHost =
    process.env.PLATFORM_DOMAIN ?? h.get('host') ?? 'localhost:3000'
  const protocol = platformHost.includes('localhost') ? 'http' : 'https'
  const url = `${protocol}://${platformHost}/cadastro?ref=${tenant.referral.code}`
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header>
        <span className="eyebrow text-vinho">{tp('eyebrow')}</span>
        <h1 className="mt-2 font-heading text-3xl text-bordo">{tp('title')}</h1>
        <p className="mt-2 text-sm text-texto-suave">{tp('hint')}</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <article className="rounded-xl border border-border p-5">
          <Users className="size-5 text-vinho" />
          <p className="mt-3 text-3xl font-semibold text-bordo">
            {tenant.referral.referrals}
          </p>
          <p className="text-sm text-texto-suave">lojas indicadas</p>
        </article>
        <article className="rounded-xl border border-border p-5">
          <Gift className="size-5 text-vinho" />
          <p className="mt-3 font-mono text-lg font-semibold text-bordo">
            {tenant.referral.code}
          </p>
          <p className="text-sm text-texto-suave">seu código permanente</p>
        </article>
      </div>
      <section className="rounded-xl bg-creme p-6">
        <h2 className="flex items-center gap-2 font-semibold text-bordo">
          <Store className="size-5" /> Link de indicação
        </h2>
        <p className="mt-3 break-all rounded-lg bg-background p-3 font-mono text-xs">
          {url}
        </p>
        <p className="mt-3 text-xs text-texto-suave">
          A atribuição acontece no cadastro e não depende de cookies de
          terceiros.
        </p>
      </section>
    </div>
  )
}
