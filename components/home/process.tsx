import { ScrollReveal } from '@/components/ui/scroll-reveal'

/**
 * Como a loja trabalha, em quatro passos. Seção escura: quebra o pergaminho
 * contínuo e separa o catálogo (acima) da prova social (abaixo).
 */
const STEPS = [
  {
    number: '01',
    title: 'Seleção',
    description:
      'Flores escolhidas manualmente no dia da montagem, direto de produtores locais. Nada de estoque parado.',
  },
  {
    number: '02',
    title: 'Criação',
    description:
      'Arranjos montados à mão por nossos floristas, um a um. Cada peça nasce única.',
  },
  {
    number: '03',
    title: 'Cuidado',
    description:
      'Hidratação, embalagem térmica e proteção para que a flor chegue como saiu do ateliê.',
  },
  {
    number: '04',
    title: 'Entrega',
    description:
      'Transporte próprio em toda a cidade, com janela de horário combinada no pedido.',
  },
]

export function Process() {
  return (
    <section className="bg-tinta py-32 text-creme md:py-40">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <ScrollReveal className="flex max-w-2xl flex-col gap-5">
          <span className="eyebrow text-dourado-claro">Como fazemos</span>
          <h2 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] font-light text-creme text-balance">
            Do campo à sua porta em <em className="italic text-dourado-claro">um dia</em>
          </h2>
          <p className="text-sm leading-[1.8] text-creme/70 text-pretty">
            Um processo curto de propósito: quanto menos tempo entre o corte e a
            entrega, mais tempo a flor dura na casa de quem recebe.
          </p>
        </ScrollReveal>

        <ol className="mt-16 grid gap-12 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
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
