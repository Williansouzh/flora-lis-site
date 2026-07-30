import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SmartImage } from '@/components/ui/smart-image'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { Magnetic } from '@/components/ui/magnetic'
import type { HeroStyle } from '@/types/settings'

interface HeroProps {
  title?: string
  subtitle?: string
  image?: string
  style?: HeroStyle
  /** Nome da loja — usado no alt da foto e no olho-de-seção. */
  storeName?: string
  /** Frase curta do painel Aparência ("Floricultura artesanal · Desde 2019"). */
  eyebrow?: string
  /** Sobrescreve o botão principal (usado pela campanha ativa). */
  ctaLabel?: string
  ctaHref?: string
}

const DEFAULT_TITLE = 'Flores que traduzem o que as palavras não alcançam'
const DEFAULT_SUBTITLE =
  'Buquês, arranjos e presentes criados à mão. Entregamos emoção com entrega no mesmo dia em toda a cidade.'

/**
 * Divide o título para grifar as últimas palavras em itálico dourado. Fica no
 * servidor de propósito: o destaque é tipográfico, não precisa de JS.
 */
function splitTitle(title: string): { head: string; tail: string } {
  const words = title.trim().split(/\s+/)
  if (words.length < 4) return { head: title, tail: '' }
  return {
    head: words.slice(0, -2).join(' '),
    tail: words.slice(-2).join(' '),
  }
}

export function Hero({
  title,
  subtitle,
  image,
  style = 'padrao',
  storeName,
  eyebrow,
  ctaLabel,
  ctaHref,
}: HeroProps) {
  const heading = title?.trim() || DEFAULT_TITLE
  const description = subtitle?.trim() || DEFAULT_SUBTITLE
  const heroImage = image?.trim() || '/images/hero.png'
  const label = eyebrow?.trim() || 'Floricultura artesanal'
  const alt = storeName ? `Arranjos florais da ${storeName}` : 'Arranjos florais da loja'
  const { head, tail } = splitTitle(heading)

  // Variantes claras lado a lado. `padrao_invertido` só troca a ORDEM das
  // colunas no desktop — no mobile as duas empilham texto→foto, porque começar
  // por uma foto de 4:5 empurraria o título inteiro para fora da primeira tela.
  if (style === 'padrao' || style === 'padrao_invertido') {
    const inverted = style === 'padrao_invertido'
    return (
      <section className="border-b border-border bg-secondary">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 md:grid-cols-2 md:px-12 md:py-32">
          <div className={cn('flex flex-col gap-8', inverted && 'md:order-2')}>
            <span className="eyebrow text-vinho">{label}</span>
            <h1 className="font-heading text-[clamp(2.5rem,6vw,4.5rem)] font-light text-texto text-balance">
              {head} {tail && <em className="italic text-vinho">{tail}</em>}
            </h1>
            <p className="max-w-md text-sm leading-[1.8] text-muted-foreground text-pretty">
              {description}
            </p>
            <HeroCta variant="dark" ctaLabel={ctaLabel} ctaHref={ctaHref} />
          </div>

          <ScrollReveal
            variant="clip"
            className={cn(
              'relative aspect-[4/5] overflow-hidden md:aspect-[3/4]',
              inverted && 'md:order-1',
            )}
          >
            <SmartImage
              src={heroImage}
              alt={alt}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className="parallax-media object-cover"
            />
          </ScrollReveal>
        </div>
      </section>
    )
  }

  /*
   * Variante "minimal": tipografia sobre a cor principal da loja, sem foto.
   * É a única que não carrega imagem — serve a lojas sem acervo fotográfico
   * bom, onde uma foto fraca custa mais do que a ausência dela.
   *
   * Como o imersivo, sobe com `-mt-24` para passar sob a barra fixa (é o que
   * permite o cabeçalho transparente aqui) e devolve esse espaço no padding
   * superior — daí o `pt` maior que o `pb`.
   */
  if (style === 'minimal') {
    return (
      <section className="hero-overlap -mt-24 border-b border-vinho-escuro bg-vinho">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 px-6 pb-28 pt-52 text-center md:px-12 md:pb-40 md:pt-64">
          <span className="hero-in eyebrow text-dourado-claro">{label}</span>
          <h1
            className="hero-in font-heading text-[clamp(2.5rem,6.5vw,5rem)] font-light text-creme text-balance"
            style={{ '--delay': '200ms' } as React.CSSProperties}
          >
            {head} {tail && <em className="italic text-dourado-claro">{tail}</em>}
          </h1>
          <p
            className="hero-in max-w-[32rem] text-sm leading-[1.8] text-creme/75 text-pretty"
            style={{ '--delay': '400ms' } as React.CSSProperties}
          >
            {description}
          </p>
          <div
            className="hero-in"
            style={{ '--delay': '600ms' } as React.CSSProperties}
          >
            <HeroCta variant="light" ctaLabel={ctaLabel} ctaHref={ctaHref} />
          </div>
        </div>
      </section>
    )
  }

  /*
   * Variante "lateral duplo": texto centralizado entre duas faixas verticais
   * com a mesma foto em recorte estreito. No mobile as faixas somem (não há
   * largura para três colunas) e sobra uma faixa horizontal única sob o texto,
   * para que a loja não perca a imagem por completo.
   */
  if (style === 'lateral_duplo') {
    return (
      <section className="border-b border-border bg-secondary">
        <div className="mx-auto grid max-w-7xl items-stretch gap-8 px-6 py-20 md:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)_minmax(0,1fr)] md:gap-10 md:px-12 md:py-28">
          <ScrollReveal
            variant="clip"
            className="relative hidden overflow-hidden md:block"
          >
            <SmartImage
              src={heroImage}
              alt={alt}
              fill
              priority
              sizes="20vw"
              className="object-cover [filter:saturate(0.75)]"
            />
          </ScrollReveal>

          <div className="flex flex-col items-center gap-8 text-center">
            <span className="eyebrow text-vinho">{label}</span>
            <h1 className="font-heading text-[clamp(2.25rem,5vw,4rem)] font-light text-texto text-balance">
              {head} {tail && <em className="italic text-vinho">{tail}</em>}
            </h1>
            {/* Filete dourado: a "assinatura" que separa este layout do padrão. */}
            <span aria-hidden className="block h-px w-16 bg-dourado" />
            <p className="max-w-md text-sm leading-[1.8] text-muted-foreground text-pretty">
              {description}
            </p>
            <div className="flex justify-center">
              <HeroCta variant="dark" ctaLabel={ctaLabel} ctaHref={ctaHref} />
            </div>
          </div>

          <ScrollReveal
            variant="clip"
            className="relative hidden overflow-hidden md:block"
          >
            <SmartImage
              src={heroImage}
              alt=""
              fill
              sizes="20vw"
              className="object-cover object-right [filter:saturate(0.75)]"
            />
          </ScrollReveal>

          <div className="relative aspect-[16/9] overflow-hidden md:hidden">
            <SmartImage
              src={heroImage}
              alt={alt}
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>
    )
  }

  // Variante "imersivo" (default deste ponto em diante): foto em tela cheia
  // sob a barra transparente.
  return (
    <section className="vignette hero-overlap relative -mt-24 flex min-h-dvh items-center overflow-hidden bg-tinta">
      <div className="grain absolute inset-0">
        <SmartImage
          src={heroImage}
          alt={alt}
          fill
          priority
          sizes="100vw"
          className="animate-slow-zoom object-cover opacity-35 [filter:saturate(0.7)_contrast(1.1)]"
        />
      </div>

      <div className="relative mx-auto w-full max-w-7xl px-6 pt-24 text-center md:px-12">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-8">
          <span
            className="hero-in eyebrow text-dourado-claro"
            style={{ '--delay': '300ms' } as React.CSSProperties}
          >
            {label}
          </span>

          <h1
            className="hero-in font-heading text-[clamp(2.75rem,7vw,5.5rem)] font-light text-creme text-balance"
            style={{ '--delay': '600ms' } as React.CSSProperties}
          >
            {head}{' '}
            {tail && <em className="italic text-dourado-claro">{tail}</em>}
          </h1>

          <p
            className="hero-in max-w-[30rem] text-sm leading-[1.8] text-creme/75 text-pretty"
            style={{ '--delay': '900ms' } as React.CSSProperties}
          >
            {description}
          </p>

          <div
            className="hero-in"
            style={{ '--delay': '1200ms' } as React.CSSProperties}
          >
            <HeroCta variant="light" ctaLabel={ctaLabel} ctaHref={ctaHref} />
          </div>
        </div>
      </div>

      {/* Indicador de rolagem: linha fina que pulsa no rodapé do hero. */}
      <div
        aria-hidden
        className="hero-in absolute inset-x-0 bottom-10 flex justify-center"
        style={{ '--delay': '2000ms' } as React.CSSProperties}
      >
        <span className="animate-scroll-hint block h-12 w-px bg-creme/60" />
      </div>
    </section>
  )
}

/**
 * Par de chamadas do hero. `light` = sobre foto escura (botão pergaminho),
 * `dark` = sobre fundo claro (botão vinho). Em ambos o preenchimento do hover
 * sobe de baixo via `.btn-fill`.
 */
function HeroCta({
  variant,
  ctaLabel,
  ctaHref,
}: {
  variant: 'light' | 'dark'
  ctaLabel?: string
  ctaHref?: string
}) {
  const light = variant === 'light'
  const primaryHref = ctaHref?.trim() || '/produtos'
  const primaryLabel = ctaLabel?.trim() || 'Explorar coleção'
  return (
    /*
     * No hero imersivo (`light`) o conteúdo é centralizado. No mobile os dois
     * botões não cabem lado a lado e quebravam para duas linhas SEM
     * justify-center — cada um alinhava à esquerda, e como têm larguras
     * diferentes, ficavam desencontrados. Aqui empilham centralizados no
     * mobile e voltam a ser linha centralizada no `sm`. O hero padrão (`dark`)
     * é um bloco à esquerda, então mantém o alinhamento à esquerda.
     */
    <div
      className={
        light
          ? 'flex flex-col items-center gap-4 sm:flex-row sm:flex-wrap sm:justify-center'
          : 'flex flex-wrap items-center gap-4'
      }
    >
      <Magnetic>
      <Link
        href={primaryHref}
        style={{ '--fill': 'var(--vinho)' } as React.CSSProperties}
        className={
          light
            ? 'btn-fill group inline-flex items-center gap-3 bg-creme px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-tinta transition-colors duration-500 ease-editorial hover:text-creme'
            : 'btn-fill group inline-flex items-center gap-3 bg-vinho px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-creme transition-colors duration-500 ease-editorial'
        }
      >
        {primaryLabel}
        <ArrowRight
          className="size-3.5 transition-transform duration-300 ease-editorial group-hover:translate-x-1"
          strokeWidth={1.5}
        />
      </Link>
      </Magnetic>

      <Link
        href="/eventos"
        className={
          light
            ? 'inline-flex items-center px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-creme/80 ring-1 ring-inset ring-creme/35 transition-colors duration-500 ease-editorial hover:text-dourado-claro hover:ring-dourado-claro'
            : 'inline-flex items-center px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-texto ring-1 ring-inset ring-border transition-colors duration-500 ease-editorial hover:text-vinho hover:ring-vinho'
        }
      >
        Eventos &amp; workshops
      </Link>
    </div>
  )
}
