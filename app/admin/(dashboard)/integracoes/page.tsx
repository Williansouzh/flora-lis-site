import { headers } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { Copy, ExternalLink, PlugZap } from 'lucide-react'
import { IntegrationWebhookForm } from '@/components/admin/integration-webhook-form'
import { tenantRepository } from '@/lib/repositories'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'

export default async function IntegrationsPage() {
  const tp = await getTranslations('admin.shell.pages.integrations')
  const access = await tenantRepository.me()
  if (!access.limits.allowIntegrations)
    return (
      <PlanUpgradeRequired
        feature="API, webhooks e feeds"
        plan={access.planLabel}
      />
    )
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto =
    h.get('x-forwarded-proto') ??
    (host.startsWith('localhost') ? 'http' : 'https')
  const origin = `${proto}://${host}`
  const feeds = [
    {
      title: 'Google Merchant / Shopping',
      description:
        'Feed XML atualizado a partir dos produtos ativos, estoque e preço real.',
      url: `${origin}/feed/google-merchant.xml`,
    },
    {
      title: 'Catálogo Meta',
      description:
        'CSV compatível com importação programada para Instagram e Facebook.',
      url: `${origin}/feed/meta.csv`,
    },
  ]
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header>
        <span className="eyebrow text-vinho">{tp('eyebrow')}</span>
        <h1 className="mt-2 font-heading text-3xl text-bordo">{tp('title')}</h1>
        <p className="mt-2 text-sm text-texto-suave">{tp('hint')}</p>
      </header>
      <div className="grid gap-4">
        {feeds.map((feed) => (
          <article
            key={feed.title}
            className="rounded-xl border border-border bg-background p-5"
          >
            <PlugZap className="size-5 text-vinho" />
            <h2 className="mt-3 font-semibold text-bordo">{feed.title}</h2>
            <p className="mt-1 text-sm text-texto-suave">{feed.description}</p>
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-creme/70 p-3">
              <code className="min-w-0 flex-1 truncate text-xs">
                {feed.url}
              </code>
              <Copy
                className="size-4 text-texto-suave"
                aria-label={tp('copyUrl')}
              />
              <a
                href={feed.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Abrir ${feed.title}`}
              >
                <ExternalLink className="size-4 text-vinho" />
              </a>
            </div>
          </article>
        ))}
      </div>
      <IntegrationWebhookForm />
    </div>
  )
}
