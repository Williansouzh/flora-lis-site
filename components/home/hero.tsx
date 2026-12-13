import { ArrowRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { LocaleLink } from '@/components/i18n/locale-link'
import { cn } from '@/lib/utils'
import { SmartImage } from '@/components/ui/smart-image'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { Magnetic } from '@/components/ui/magnetic'
import { FlowerStage, type FlowerVariant } from '@/components/home/flower-stage'
import { FlowerSlides } from '@/components/home/flower-slides'
import { deriveFlowerTheme, isFlowerStyle } from '@/lib/flower-theme'
import type { FlowerSlideData } from '@/lib/flower-slides'
import {
  HERO_CTA_DEFAULTS,
  HERO_HEIGHT_CLASS,
  type HeroAlign,
  type HeroHeight,
  type HeroSecondaryCta,
  type HeroStyle,
  type HeroTitleAccent,
  type HeroVerticalAlign,
} from '@/types/settings'

interface HeroProps {
  title?: string
  subtitle?: string
  image?: string
  style?: HeroStyle
  /** Nome da loja — usado no alt da foto e no olho-de-seção. */
  storeName?: string
  /** Linha curta acima do título. Vazio = a loja não escreveu nenhuma. */
  eyebrow?: string
  /** Sobrescreve o botão principal (usado pela campanha ativa). */
  ctaLabel?: string
  ctaHref?: string
  /** Segundo botão — configurável pela loja em Aparência. */
  secondaryCta?: HeroSecondaryCta
  secondaryCtaLabel?: string
  secondaryCtaHref?: string
  /** Alavancas finas: alinhamento, altura e grifo do título. */
  align?: HeroAlign
  verticalAlign?: HeroVerticalAlign
  height?: HeroHeight
  titleAccent?: HeroTitleAccent
  /**
   * Cor-base do layout `em_flor`: dela saem o gradiente, a luz, o texto e as
   * pétalas. Campanha manda a cor da campanha; senão, a cor principal da loja.
   */
  flowerAccent?: string
  /**
   * Slides de buquês (produtos) do layout `flor_slides`, já montados no
   * servidor (`buildFlowerSlides`). Sem slides, o layout cai no `flor_cheia`.
   */
  flowerSlides?: FlowerSlideData[]
  /**
   * Os layouts em tela cheia sobem e passam sob a barra fixa — só na home, onde
   * a barra é transparente. Na página de campanha a barra é sólida: `false`.
   */
  underHeader?: boolean
}

type SolidAlign = Exclude<HeroAlign, 'auto'>

/**
 * Alinhamento que cada layout já tinha antes de a alavanca existir. É o que
 * `auto` significa — e é por isso que `auto` é o default: uma loja que nunca
 * abriu esta tela não pode ver o banner mudar sozinho.
 */
const NATURAL_ALIGN: Record<HeroStyle, SolidAlign> = {
  padrao: 'esquerda',
  padrao_invertido: 'esquerda',
  imersivo: 'centro',
  minimal: 'centro',
  lateral_duplo: 'centro',
  split_sangrado: 'esquerda',
  faixa_compacta: 'esquerda',
  moldura: 'centro',
  em_flor: 'esquerda',
  flor_centro: 'centro',
  flor_cheia: 'esquerda',
  flor_editorial: 'centro',
  flor_slides: 'esquerda',
}

/** Altura natural de cada layout (só os de foto cheia reservam tela). */
const NATURAL_HEIGHT: Record<HeroStyle, string> = {
  padrao: '',
  padrao_invertido: '',
  imersivo: 'min-h-dvh',
  minimal: '',
  lateral_duplo: '',
  split_sangrado: 'md:min-h-[80vh]',
  faixa_compacta: 'md:min-h-[38vh]',
  moldura: 'min-h-[85vh]',
  em_flor: '',
  flor_centro: '',
  flor_cheia: '',
  flor_editorial: '',
  flor_slides: '',
}

const ALIGN_CLASS: Record<SolidAlign, string> = {
  esquerda: 'items-start text-left',
  centro: 'items-center text-center',
  direita: 'items-end text-right',
}

/** Justificação da linha de botões — acompanha o alinhamento do texto. */
const CTA_JUSTIFY: Record<SolidAlign, string> = {
  esquerda: 'justify-start',
  centro: 'justify-center',
  direita: 'justify-end',
}

const VERTICAL_CLASS: Record<Exclude<HeroVerticalAlign, 'auto'>, string> = {
  topo: 'items-start',
  meio: 'items-center',
  base: 'items-end',
}

/**
 * Divide o título para grifar as últimas palavras em itálico dourado. Fica no
 * servidor de propósito: o destaque é tipográfico, não precisa de JS.
 */
function splitTitle(
  title: string,
  accent: HeroTitleAccent,
): { head: string; tail: string } {
  if (accent === 'off') return { head: title, tail: '' }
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
  secondaryCta = 'on',
  secondaryCtaLabel,
  secondaryCtaHref,
  align = 'auto',
  verticalAlign = 'auto',
  height = 'auto',
  titleAccent = 'on',
  flowerAccent,
  flowerSlides,
  underHeader = false,
}: HeroProps) {
  const t = useTranslations('storefront.home.hero')
  const heading = title?.trim() || t('title')
  const description = subtitle?.trim() || t('subtitle')
  const heroImage = image?.trim() || '/images/hero.png'
  const alt = storeName
    ? t('imageAltWithStore', { store: storeName })
    : t('imageAlt')
  const { head, tail } = splitTitle(heading, titleAccent)

  const solidAlign: SolidAlign = align === 'auto' ? NATURAL_ALIGN[style] : align
  const heightClass =
    height === 'auto' ? NATURAL_HEIGHT[style] : HERO_HEIGHT_CLASS[height]

  const text = {
    label: eyebrow?.trim() || '',
    head,
    tail,
    description,
    align: solidAlign,
    ctaLabel,
    ctaHref,
    secondaryCta,
    secondaryCtaLabel,
    secondaryCtaHref,
  }

  /*
   * Família "em flor": buquê recortado sobre um gradiente derivado de UMA cor,
   * com raios de luz e pétalas. O palco é client (animação); o texto continua
   * sendo o `HeroText`, só com o tom claro/escuro que a paleta pede.
   *
   * `flor_slides` troca o texto do banner pelos produtos (um slide por buquê,
   * com descrição e preço). Sem produtos com foto, vira `flor_cheia` com a
   * imagem do banner — nunca uma tela vazia.
   */
  if (isFlowerStyle(style)) {
    const slides = style === 'flor_slides' ? (flowerSlides ?? []) : []
    if (slides.length > 0) {
      const ts = (key: string, values?: Record<string, string | number>) =>
        t(key as never, values as never)
      return (
        <FlowerSlides
          slides={slides}
          heading={heading}
          eyebrow={text.label || undefined}
          underHeader={underHeader}
          labels={{
            region: ts('slidesRegion'),
            prev: ts('slidesPrev'),
            next: ts('slidesNext'),
            cta: ts('slidesCta'),
            goTo: slides.map((_, i) =>
              ts('slidesGoTo', { index: i + 1, total: slides.length }),
            ),
            was: slides.map((s) =>
              s.compareLabel ? ts('slidesDiscount', { price: s.compareLabel }) : '',
            ),
          }}
        />
      )
    }

    const variant: FlowerVariant =
      style === 'flor_centro'
        ? 'centro'
        : style === 'flor_cheia' || style === 'flor_slides'
          ? 'cheia'
          : style === 'flor_editorial'
            ? 'editorial'
            : 'split'
    const flower = deriveFlowerTheme(flowerAccent)
    const editorial = variant === 'editorial'
    return (
      <FlowerStage
        variant={variant}
        theme={flower}
        image={{ src: heroImage, alt }}
        underHeader={underHeader && (variant === 'cheia' || editorial)}
        headline={editorial ? { head, tail } : undefined}
      >
        <HeroText
          {...text}
          align={variant === 'centro' || editorial ? 'centro' : text.align}
          tone={flower.mode === 'deep' ? 'light' : 'dark'}
          hideHeading={editorial}
          // Em tela cheia um botão só: o segundo competiria com o buquê pelo mesmo espaço.
          secondaryCta={variant === 'cheia' || editorial ? 'off' : text.secondaryCta}
          animated
        />
      </FlowerStage>
    )
  }

  // Variantes claras lado a lado. `padrao_invertido` só troca a ORDEM das
  // colunas no desktop — no mobile as duas empilham texto→foto, porque começar
  // por uma foto de 4:5 empurraria o título inteiro para fora da primeira tela.
  if (style === 'padrao' || style === 'padrao_invertido') {
    const inverted = style === 'padrao_invertido'
    return (
      <section
        className={cn(
          'hero-typeset border-b border-border bg-secondary',
          heightClass,
        )}
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 md:grid-cols-2 md:px-12 md:py-32">
          <div className={cn(inverted && 'md:order-2')}>
            <HeroText {...text} tone="dark" />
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
      <section
        className={cn(
          'hero-typeset hero-overlap -mt-24 border-b border-vinho-escuro bg-vinho',
          heightClass,
        )}
      >
        <div className="mx-auto flex max-w-4xl px-6 pb-28 pt-52 md:px-12 md:pb-40 md:pt-64">
          <HeroText {...text} tone="light" animated />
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
      <section
        className={cn(
          'hero-typeset border-b border-border bg-secondary',
          heightClass,
        )}
      >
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

          <div className="flex flex-col justify-center">
            <HeroText {...text} tone="dark" rule />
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

  /*
   * Variante "split sangrado": meio a meio SEM contenção — a foto encosta na
   * borda da janela e acompanha a altura do bloco de texto. É o mesmo par
   * texto/foto do padrão, mas sem `max-w` e sem respiro, o que muda
   * completamente a leitura da primeira tela.
   */
  if (style === 'split_sangrado') {
    return (
      <section
        className={cn(
          'hero-typeset border-b border-border md:grid md:grid-cols-2',
          heightClass,
        )}
      >
        <div
          className={cn(
            'flex bg-secondary px-6 py-20 md:px-14 md:py-24',
            verticalAlign === 'auto'
              ? 'items-center'
              : VERTICAL_CLASS[verticalAlign],
          )}
        >
          <HeroText {...text} tone="dark" />
        </div>
        <div className="relative aspect-[4/3] md:aspect-auto">
          <SmartImage
            src={heroImage}
            alt={alt}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      </section>
    )
  }

  /*
   * Variante "faixa compacta": banner baixo, com a foto ao fundo, para que a
   * grade de produtos apareça já na primeira tela. É a única alavanca aqui que
   * é de conversão, e não de estética.
   */
  if (style === 'faixa_compacta') {
    return (
      <section
        className={cn(
          'hero-typeset relative flex overflow-hidden border-b border-border bg-tinta',
          heightClass,
          verticalAlign === 'auto'
            ? 'items-center'
            : VERTICAL_CLASS[verticalAlign],
        )}
      >
        <HeroPhoto src={heroImage} alt={alt} />
        <div className="relative mx-auto w-full max-w-7xl px-6 py-14 md:px-12 md:py-16">
          <HeroText {...text} tone="light" compact />
        </div>
      </section>
    )
  }

  /*
   * Variante "moldura": foto sangrada com o texto dentro de uma moldura
   * translúcida. Resolve a foto "ocupada" — aquela em que o texto solto por
   * cima some no meio do arranjo.
   */
  if (style === 'moldura') {
    return (
      <section
        className={cn(
          'hero-typeset hero-overlap relative -mt-24 flex overflow-hidden bg-tinta',
          heightClass,
          verticalAlign === 'auto'
            ? 'items-center'
            : VERTICAL_CLASS[verticalAlign],
        )}
      >
        <HeroPhoto src={heroImage} alt={alt} zoom />
        <div className="relative mx-auto w-full max-w-4xl px-6 pb-16 pt-32 md:px-12 md:pb-20 md:pt-40">
          <div className="border border-creme/25 bg-tinta/45 p-8 backdrop-blur-[2px] md:p-14">
            <HeroText {...text} tone="light" animated />
          </div>
        </div>
      </section>
    )
  }

  // Variante "imersivo" (default deste ponto em diante): foto em tela cheia
  // sob a barra transparente.
  return (
    <section
      className={cn(
        'vignette hero-typeset hero-overlap relative -mt-24 flex overflow-hidden bg-tinta',
        heightClass,
        verticalAlign === 'auto'
          ? 'items-center'
          : VERTICAL_CLASS[verticalAlign],
      )}
    >
      <HeroPhoto src={heroImage} alt={alt} grain zoom />

      <div className="relative mx-auto w-full max-w-7xl px-6 pt-24 md:px-12">
        <div className="mx-auto max-w-3xl">
          <HeroText {...text} tone="light" animated />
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
 * Foto de fundo dos layouts escuros. A opacidade vem de `--hero-photo-opacity`
 * (emitida pelo tema da loja) e NÃO de uma classe fixa: era `opacity-35` para
 * todo mundo, o que apagava foto já escura e não salvava foto clara demais.
 * O fallback repete o valor histórico, para loja sem tema salvo.
 */
function HeroPhoto({
  src,
  alt,
  grain,
  zoom,
}: {
  src: string
  alt: string
  grain?: boolean
  zoom?: boolean
}) {
  return (
    <div className={cn('absolute inset-0', grain && 'grain')}>
      {/* A opacidade fica no contêiner: o SmartImage não aceita `style`, e o
          efeito é o mesmo — a div não envolve mais nada além da foto. */}
      <div
        className="absolute inset-0"
        style={{ opacity: 'var(--hero-photo-opacity, 0.35)' }}
      >
        <SmartImage
          src={src}
          alt={alt}
          fill
          priority
          sizes="100vw"
          className={cn(
            'object-cover [filter:saturate(0.7)_contrast(1.1)]',
            zoom && 'animate-slow-zoom',
          )}
        />
      </div>
    </div>
  )
}

interface HeroTextProps {
  label: string
  head: string
  tail: string
  description: string
  align: SolidAlign
  tone: 'light' | 'dark'
  ctaLabel?: string
  ctaHref?: string
  secondaryCta: HeroSecondaryCta
  secondaryCtaLabel?: string
  secondaryCtaHref?: string
  /** Entrada escalonada — só nos layouts que ocupam a tela inteira. */
  animated?: boolean
  /** Filete dourado entre título e texto (assinatura do "lateral duplo"). */
  rule?: boolean
  /** Tipografia menor e sem subtítulo longo, para a faixa baixa. */
  compact?: boolean
  /** Não desenha o <h1>: o layout editorial já o desenha, gigante, atrás do buquê. */
  hideHeading?: boolean
}

/**
 * Bloco de texto do banner. Existe como componente porque as oito variantes
 * repetiam olho-de-seção, título, descrição e botões — cada alavanca nova
 * (alinhamento, grifo, segundo botão) teria de ser copiada oito vezes.
 */
function HeroText({
  label,
  head,
  tail,
  description,
  align,
  tone,
  ctaLabel,
  ctaHref,
  secondaryCta,
  secondaryCtaLabel,
  secondaryCtaHref,
  animated,
  rule,
  compact,
  hideHeading,
}: HeroTextProps) {
  const light = tone === 'light'
  const delay = (ms: number) =>
    animated ? ({ '--delay': `${ms}ms` } as React.CSSProperties) : undefined
  const cls = (base: string) => cn(animated && 'hero-in', base)

  return (
    <div className={cn('flex flex-col gap-8', ALIGN_CLASS[align])}>
      {label && (
        <span
          className={cls(
            cn('eyebrow', light ? 'text-dourado-claro' : 'text-vinho'),
          )}
          style={delay(300)}
        >
          {label}
        </span>
      )}

      {!hideHeading && (
        <h1
          className={cls(
            cn(
              'font-heading font-light text-balance',
              compact
                ? 'text-[clamp(1.75rem,4vw,3rem)]'
                : 'text-[clamp(2.5rem,6vw,4.5rem)]',
              light ? 'text-creme' : 'text-texto',
            ),
          )}
          style={delay(600)}
        >
          {head}{' '}
          {tail && (
            <em
              className={cn(
                'italic',
                light ? 'text-dourado-claro' : 'text-vinho',
              )}
            >
              {tail}
            </em>
          )}
        </h1>
      )}

      {rule && <span aria-hidden className="block h-px w-16 bg-dourado" />}

      <p
        className={cls(
          cn(
            'max-w-md text-sm leading-[1.8] text-pretty',
            light ? 'text-creme/75' : 'text-muted-foreground',
          ),
        )}
        style={delay(900)}
      >
        {description}
      </p>

      <div className={cls('')} style={delay(1200)}>
        <HeroCta
          variant={tone}
          align={align}
          ctaLabel={ctaLabel}
          ctaHref={ctaHref}
          secondaryCta={secondaryCta}
          secondaryCtaLabel={secondaryCtaLabel}
          secondaryCtaHref={secondaryCtaHref}
        />
      </div>
    </div>
  )
}

/**
 * Par de chamadas do hero. `light` = sobre foto escura (botão pergaminho),
 * `dark` = sobre fundo claro (botão vinho). Em ambos o preenchimento do hover
 * sobe de baixo via `.btn-fill`.
 */
function HeroCta({
  variant,
  align,
  ctaLabel,
  ctaHref,
  secondaryCta,
  secondaryCtaLabel,
  secondaryCtaHref,
}: {
  variant: 'light' | 'dark'
  align: SolidAlign
  ctaLabel?: string
  ctaHref?: string
  secondaryCta: HeroSecondaryCta
  secondaryCtaLabel?: string
  secondaryCtaHref?: string
}) {
  const t = useTranslations('storefront.home.hero')
  const light = variant === 'light'
  const primaryHref = ctaHref?.trim() || HERO_CTA_DEFAULTS.ctaHref
  const primaryLabel = ctaLabel?.trim() || t('cta')
  const secondaryHref =
    secondaryCtaHref?.trim() || HERO_CTA_DEFAULTS.secondaryHref
  const secondaryLabel = secondaryCtaLabel?.trim() || t('secondaryCta')

  return (
    /*
     * No mobile os dois botões não cabem lado a lado e quebravam para duas
     * linhas desencontradas (larguras diferentes, cada um alinhando sozinho).
     * Aqui empilham seguindo o alinhamento escolhido e voltam a ser uma linha
     * a partir do `sm`.
     */
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center',
        align === 'esquerda' && 'items-start',
        align === 'centro' && 'items-center',
        align === 'direita' && 'items-end',
        CTA_JUSTIFY[align],
      )}
    >
      <Magnetic>
        <LocaleLink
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
        </LocaleLink>
      </Magnetic>

      {secondaryCta === 'on' && (
        <LocaleLink
          href={secondaryHref}
          className={
            light
              ? 'inline-flex items-center px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-creme/80 ring-1 ring-inset ring-creme/35 transition-colors duration-500 ease-editorial hover:text-dourado-claro hover:ring-dourado-claro'
              : 'inline-flex items-center px-10 py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-texto ring-1 ring-inset ring-border transition-colors duration-500 ease-editorial hover:text-vinho hover:ring-vinho'
          }
        >
          {secondaryLabel}
        </LocaleLink>
      )}
    </div>
  )
}
