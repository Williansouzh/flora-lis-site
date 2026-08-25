import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { BookOpen, ExternalLink, LifeBuoy, Search } from 'lucide-react'

/* Só a chave e o destino — título, descrição e termos de busca vêm do catálogo. */
const GUIDES = [
  { key: 'firstSteps', href: '/admin/dashboard' },
  { key: 'products', href: '/admin/produtos' },
  { key: 'pos', href: '/admin/pdv' },
  { key: 'fiscal', href: '/admin/fiscal' },
  { key: 'reports', href: '/admin/metricas' },
  { key: 'appearance', href: '/admin/aparencia' },
] as const

export default async function HelpPage() {
  const t = await getTranslations('admin.help')
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <span className="eyebrow text-vinho">{t('eyebrow')}</span>
        <h1 className="mt-2 font-heading text-3xl text-bordo">{t('title')}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-texto-suave">
          {t('description')}
        </p>
      </header>

      <label className="relative block">
        <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-texto-suave" />
        <input
          type="search"
          placeholder={t('search')}
          aria-label={t('search')}
          className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 outline-none focus:ring-2 focus:ring-vinho/20"
        />
      </label>

      <div className="grid gap-4 md:grid-cols-2">
        {GUIDES.map((guide) => (
          <Link
            key={guide.key}
            href={guide.href}
            className="group rounded-xl border border-border bg-background p-5 transition hover:border-vinho/40 hover:shadow-sm"
          >
            <BookOpen className="size-5 text-vinho" />
            <h2 className="mt-3 font-semibold text-bordo">
              {t(`guides.${guide.key}.title`)}
            </h2>
            <p className="mt-1 text-sm leading-6 text-texto-suave">
              {t(`guides.${guide.key}.description`)}
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-vinho">
              {t('open')} <ExternalLink className="size-3" />
            </span>
            <span className="sr-only">{t(`guides.${guide.key}.topics`)}</span>
          </Link>
        ))}
      </div>

      <section className="rounded-xl bg-creme p-6">
        <LifeBuoy className="size-6 text-vinho" />
        <h2 className="mt-3 font-semibold text-bordo">{t('stillNeedHelp')}</h2>
        <p className="mt-1 text-sm text-texto-suave">{t('supportHint')}</p>
      </section>
    </div>
  )
}
