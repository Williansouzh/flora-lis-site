import Link from 'next/link'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { Magnetic } from '@/components/ui/magnetic'

/**
 * Fechamento da home. Fundo tinta com um halo radial vinho atrás do texto —
 * o mesmo escuro do hero, para a página terminar onde começou.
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
  const customTitle = title?.trim()
  const customSubtitle = subtitle?.trim()
  return (
    <section className="relative overflow-hidden bg-tinta py-32 md:py-40">
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--vinho)_0%,transparent_70%)] opacity-25"
      />

      <ScrollReveal className="relative mx-auto flex max-w-2xl flex-col items-center px-6 text-center md:px-12">
        <h2 className="font-heading text-[clamp(2rem,5vw,3.25rem)] font-light text-creme text-balance">
          {customTitle ?? (
            <>
              Faça de hoje um dia{' '}
              <em className="italic text-dourado-claro">inesquecível</em>
            </>
          )}
        </h2>
        <p className="mt-6 max-w-[30rem] text-sm leading-[1.8] text-creme/70 text-pretty">
          {customSubtitle ??
            `Escolha o arranjo, escreva o cartão e diga o endereço. Do resto cuidamos nós — ${
              storeName ? `a ${storeName}` : 'a loja'
            } entrega no mesmo dia.`}
        </p>

        <div className="mt-12 flex w-full flex-col items-center gap-4 sm:w-auto sm:flex-row">
          <Magnetic className="w-full sm:w-auto">
            <Link
              href="/produtos"
              style={{ '--fill': 'var(--vinho)' } as React.CSSProperties}
              className="btn-fill block w-full bg-creme px-10 py-4 text-center text-[0.6875rem] uppercase tracking-[0.15em] text-tinta transition-colors duration-500 ease-editorial hover:text-creme sm:w-auto"
            >
              Escolher um buquê
            </Link>
          </Magnetic>
          <Link
            href="/sobre"
            className="w-full px-10 py-4 text-center text-[0.6875rem] uppercase tracking-[0.15em] text-creme/80 ring-1 ring-inset ring-creme/35 transition-colors duration-500 ease-editorial hover:text-dourado-claro hover:ring-dourado-claro sm:w-auto"
          >
            Conhecer a loja
          </Link>
        </div>
      </ScrollReveal>
    </section>
  )
}
