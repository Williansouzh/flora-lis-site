import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { ArrowLeft, ArrowRight, Lightbulb } from 'lucide-react'
import { AdminPageHeader } from '@/components/admin/admin-page-header'
import { findHelpGuide } from '@/lib/help/guides'

interface Step {
  title: string
  text: string
}

export default async function HelpGuidePage({ params }: { params: Promise<{ guide: string }> }) {
  const { guide: key } = await params
  const guide = findHelpGuide(key)
  if (!guide) notFound()

  const t = await getTranslations('admin.help')
  const steps = t.raw(`guides.${guide.key}.steps`) as Record<string, Step>
  const tips = t.raw(`guides.${guide.key}.tips`) as Record<string, string>
  const stepList = Object.values(steps)
  const tipList = Object.values(tips)
  const planNote = t(`guides.${guide.key}.planNote`)

  return (
    <div className="mx-auto max-w-3xl space-y-6 sm:space-y-8">
      <Link href="/admin/ajuda" className="-my-2 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-vinho outline-none hover:underline focus-visible:ring-2 focus-visible:ring-vinho/40">
        <ArrowLeft className="size-4" /> {t('ui.back')}
      </Link>

      <AdminPageHeader
        title={t(`guides.${guide.key}.title`)}
        description={t(`guides.${guide.key}.description`)}
        action={
          <Link
            href={guide.href}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-vinho px-4 text-sm font-semibold text-white outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-vinho/40 focus-visible:ring-offset-2 sm:h-10"
          >
            {t('ui.openScreen')} <ArrowRight className="size-4" />
          </Link>
        }
      />

      <p className="break-words leading-7 text-foreground">{t(`guides.${guide.key}.intro`)}</p>
      {planNote && (
        <p className="rounded-lg border border-dourado/40 bg-creme/60 px-4 py-3 text-sm leading-6 text-bordo">{planNote}</p>
      )}

      <section aria-labelledby="help-steps">
        <h2 id="help-steps" className="text-lg font-semibold text-bordo">{t('ui.steps')}</h2>
        <ol className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
          {stepList.map((step, index) => (
            <li key={step.title} className="flex gap-3 rounded-xl border border-border bg-background p-3.5 sm:gap-4 sm:p-4">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-vinho text-sm font-semibold text-white"
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="break-words font-semibold text-foreground">{step.title}</h3>
                <p className="mt-1 break-words text-sm leading-6 text-texto-suave">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {tipList.length > 0 && (
        <section aria-labelledby="help-tips" className="rounded-xl bg-creme p-4 sm:p-5">
          <h2 id="help-tips" className="flex items-center gap-2 font-semibold text-bordo">
            <Lightbulb className="size-5 text-vinho" /> {t('ui.tips')}
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 marker:text-vinho text-texto-suave">
            {tipList.map((tip) => <li key={tip}>{tip}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
