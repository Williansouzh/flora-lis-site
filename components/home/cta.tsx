import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { useTranslations } from 'next-intl'
import { LocaleLink } from '@/components/i18n/locale-link'
import { Magnetic } from '@/components/ui/magnetic'

/**
 * Fechamento da home. Fundo tinta liso, o mesmo escuro do hero, para a página terminar onde começou.
 */
export function HomeCta({
  storeName,
  title,
  subtitle,
}: {
  storeName?: string
  /** Título editável (painel Aparência). Vazio = padrão do template. */
  title?: string
  subtitle?: string
}) {
  const t = useTranslations('storefront.home.cta')
  const customTitle = title?.trim()
  const customSubtitle = subtitle?.trim()
  return (
    <section className="section-py bg-tinta">
      <ScrollReveal className="mx-auto flex max-w-2xl flex-col items-start px-6 text-left md:items-center md:px-12 md:text-center">
        <h2 className="font-heading text-[clamp(2rem,5vw,3.25rem)] font-light text-creme text-balance">
          {customTitle ??
            t.rich('title', {
              em: (chunks) => (
                <em className="italic text-dourado-claro">{chunks}</em>
              ),
            })}
        </h2>
        <p className="mt-6 max-w-[30rem] text-sm leading-prose text-creme/70 text-pretty">
          {customSubtitle ??
            t('subtitle', { store: storeName ?? t('storeFallback') })}
        </p>

        <div className="mt-10 flex w-full md:mt-12 flex-col items-center gap-4 sm:w-auto sm:flex-row">
          <Magnetic className="w-full sm:w-auto">
            <LocaleLink
              href="/produtos"
              style={{ '--fill': 'var(--vinho)' } as React.CSSProperties}
              className="btn-fill block w-full bg-creme px-10 py-4 text-center text-micro uppercase tracking-caps text-tinta transition-colors duration-500 ease-editorial hover:text-creme sm:w-auto"
            >
              {t('primary')}
            </LocaleLink>
          </Magnetic>
          <LocaleLink
            href="/sobre"
            className="w-full px-10 py-4 text-center text-micro uppercase tracking-caps text-creme/80 ring-1 ring-inset ring-creme/35 transition-colors duration-500 ease-editorial hover:text-dourado-claro hover:ring-dourado-claro sm:w-auto"
          >
            {t('secondary')}
          </LocaleLink>
        </div>
      </ScrollReveal>
    </section>
  )
}
