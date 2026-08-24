import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { useTranslations } from 'next-intl'

/**
 * Como a loja trabalha, em quatro passos. Seção escura: quebra o pergaminho
 * contínuo e separa o catálogo (acima) da prova social (abaixo).
 */
/* A numeração é do layout, não do texto: não muda com o idioma. */
const STEP_KEYS = ['selection', 'creation', 'care', 'delivery'] as const

export function Process() {
  const t = useTranslations('storefront.home.process')
  const steps = STEP_KEYS.map((key, index) => ({
    number: String(index + 1).padStart(2, '0'),
    title: t(`${key}.title`),
    description: t(`${key}.description`),
  }))
  return (
    <section className="section-py bg-tinta text-creme">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <ScrollReveal className="flex max-w-2xl flex-col gap-5">
          <span className="eyebrow text-dourado-claro">{t('eyebrow')}</span>
          <h2 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] font-light text-creme text-balance">
            {t.rich('title', {
              em: (chunks) => (
                <em className="italic text-dourado-claro">{chunks}</em>
              ),
            })}
          </h2>
          <p className="text-sm leading-[1.8] text-creme/70 text-pretty">
            {t('intro')}
          </p>
        </ScrollReveal>

        <ol className="mt-16 grid gap-12 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <ScrollReveal as="li" key={step.number} delay={index * 120}>
              <span
                aria-hidden
                className="block h-px w-full bg-gradient-to-r from-dourado/70 to-transparent"
              />
              {/*
                Numeral decorativo: a ordem já vem do <ol>, então ele é
                aria-hidden e pode viver em contraste baixo sem penalizar
                leitores de tela. Em dourado, e não no vinho do spec, porque
                vinho sobre tinta fica ilegível (~1.9:1) mesmo como ornamento.
              */}
              <p
                aria-hidden
                className="mt-8 font-heading text-5xl font-light italic text-dourado/60"
              >
                {step.number}
              </p>
              <h3 className="mt-4 font-heading text-[1.375rem] font-light text-creme">
                {step.title}
              </h3>
              <p className="mt-3 text-xs leading-[1.8] text-creme/70">
                {step.description}
              </p>
            </ScrollReveal>
          ))}
        </ol>
      </div>
    </section>
  )
}
