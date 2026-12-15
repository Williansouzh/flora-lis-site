import { getTranslations } from 'next-intl/server'
import { LifeBuoy } from 'lucide-react'
import { AdminPageHeader } from '@/components/admin/admin-page-header'
import { HelpGuideList } from '@/components/admin/help-guide-list'
import { HELP_GUIDES } from '@/lib/help/guides'

export default async function HelpPage() {
  const t = await getTranslations('admin.help')
  const guides = HELP_GUIDES.map((guide) => ({
    key: guide.key,
    title: t(`guides.${guide.key}.title`),
    description: t(`guides.${guide.key}.description`),
    topics: t(`guides.${guide.key}.topics`),
  }))

  return (
    <div className="mx-auto max-w-5xl space-y-6 sm:space-y-8">
      <AdminPageHeader title={t('title')} description={t('description')} />

      <HelpGuideList guides={guides} searchLabel={t('search')} noResults={t('ui.noResults')} />

      <section className="rounded-xl bg-creme p-4 sm:p-6">
        <LifeBuoy className="size-6 text-vinho" />
        <h2 className="mt-3 font-semibold text-bordo">{t('stillNeedHelp')}</h2>
        <p className="mt-1 text-sm leading-6 text-texto-suave">{t('supportHint')}</p>
      </section>
    </div>
  )
}
