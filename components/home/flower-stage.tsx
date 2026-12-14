'use client'

import type { CSSProperties, ReactNode } from 'react'
import { SmartImage } from '@/components/ui/smart-image'
import type { FlowerTheme } from '@/lib/flower-theme'
import { cn } from '@/lib/utils'
import {
  FlowerAtmosphere,
  flowerGradient,
  flowerInkVars,
} from './flower-backdrop'

export type FlowerVariant = 'split' | 'centro' | 'cheia' | 'editorial'

/** Tamanho do título gigante do editorial: título longo não pode estourar a tela. */
function editorialSize(length: number): string {
  if (length <= 14) return 'text-[clamp(3rem,15vw,19rem)]'
  if (length <= 26) return 'text-[clamp(2.5rem,11vw,11rem)]'
  // Título longo: menor, senão o buquê esconde metade das palavras.
  return 'text-[clamp(2rem,7.5vw,6.5rem)]'
}

const FLOAT = '[filter:drop-shadow(0_28px_30px_rgba(0,0,0,0.28))]'

/**
 * Palco dos layouts "em flor" com UM buquê: gradiente derivado de uma cor,
 * raios de luz, grão, vinheta, pétalas e o buquê flutuando com sombra no chão.
 * O texto entra como `children`, vindo do servidor — o `HeroText` da vitrine
 * continua sendo a única fonte de título, descrição e botões.
 *
 * Quatro composições:
 *  - `split`: texto à esquerda, buquê à direita (no celular, buquê em cima);
 *  - `centro`: tudo centralizado, buquê sobre o texto;
 *  - `cheia`: tela cheia, buquê enorme e o texto sobre um véu na base;
 *  - `editorial`: o título gigante ATRÁS do buquê, que o atravessa.
 *
 * `underHeader`: os layouts em tela cheia sobem e passam sob a barra fixa (como
 * o hero imersivo). Na página de campanha a barra é sólida, então ali não.
 *
 * A foto precisa ser um recorte (fundo transparente). Com uma foto comum o
 * buquê aparece como um retângulo flutuando — por isso o admin oferece o botão
 * "Enviar e tirar o fundo" no cadastro do produto.
 */
export function FlowerStage({
  variant,
  theme,
  image,
  underHeader = false,
  headline,
  children,
}: {
  variant: FlowerVariant
  theme: FlowerTheme
  image: { src: string; alt: string }
  underHeader?: boolean
  /** O título, para o editorial desenhar em tamanho gigante (é o <h1>). */
  headline?: { head: string; tail?: string }
  children: ReactNode
}) {
  const full = variant === 'cheia' || variant === 'editorial'
  const style = { background: flowerGradient(theme), ...flowerInkVars(theme) } as CSSProperties
  const veil = `linear-gradient(to top, ${theme.bg3} 8%, ${theme.bg3}d9 38%, transparent 100%)`

  const bouquet = (cls: string, priority = true) => (
    <div className={cn('flower-bouquet', cls)}>
      <div className="flower-float absolute inset-0">
        <SmartImage
          src={image.src}
          alt={image.alt}
          fill
          priority={priority}
          sizes={full ? '(max-width: 768px) 100vw, 60vw' : '(max-width: 768px) 90vw, 50vw'}
          className={cn('object-contain', FLOAT)}
        />
      </div>
      <div
        aria-hidden
        className="flower-floor pointer-events-none absolute inset-x-[22%] bottom-[2%] h-[5%] rounded-[50%] blur-[10px]"
        style={{ background: `radial-gradient(closest-side, ${theme.shade}, transparent)` }}
      />
    </div>
  )

  return (
    <section
      data-flower-mode={theme.mode}
      data-flower-variant={variant}
      className={cn(
        'hero-typeset relative isolate overflow-hidden',
        underHeader ? 'hero-overlap -mt-24' : 'border-b border-border',
        full && (underHeader ? 'min-h-svh' : 'min-h-[calc(100svh-6rem)]'),
      )}
      style={style}
    >
      <FlowerAtmosphere theme={theme} glowSide={variant === 'split' || variant === 'cheia' ? 'right' : 'center'} />

      {variant === 'split' && (
        <div
          className={cn(
            'mx-auto grid max-w-7xl grid-rows-[clamp(13rem,34svh,22rem)_auto] gap-4 px-6 pb-10 md:min-h-[min(44rem,calc(100svh-6rem))] md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:grid-rows-1 md:items-center md:gap-10 md:px-12 md:py-16',
            underHeader ? 'pt-28' : 'pt-4',
          )}
        >
          {bouquet('relative md:order-2 md:h-[min(34rem,70svh)]')}
          <div className="flower-copy md:order-1">{children}</div>
        </div>
      )}

      {variant === 'centro' && (
        <div
          className={cn(
            'mx-auto flex max-w-3xl flex-col items-center gap-4 px-6 pb-10 text-center md:gap-6 md:pb-16',
            underHeader ? 'pt-28' : 'pt-6 md:pt-10',
          )}
        >
          {bouquet('relative h-[clamp(11rem,30svh,27rem)] w-full max-w-md')}
          <div className="flower-copy flex flex-col items-center">{children}</div>
        </div>
      )}

      {variant === 'cheia' && (
        <>
          {bouquet(
            'absolute inset-x-[10%] top-[8svh] h-[36svh] sm:h-[40svh] md:inset-x-auto md:inset-y-0 md:left-auto md:right-[2%] md:top-0 md:h-full md:w-[60%] md:py-24',
          )}
          {/* Véu na base: garante o contraste do texto sobre o braço/papel do buquê. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] md:hidden"
            style={{ background: veil }}
          />
          <div className="relative z-10 mx-auto flex min-h-svh max-w-7xl flex-col justify-end px-6 pb-8 pt-[44svh] sm:pt-[50svh] md:justify-center md:px-12 md:pb-20 md:pt-28">
            <div className="flower-copy max-md:[&_h1]:text-[clamp(1.9rem,8.5vw,2.5rem)] max-md:[&_p]:leading-[1.6] md:max-w-[44%]">{children}</div>
          </div>
        </>
      )}

      {variant === 'editorial' && (
        <>
          {headline && (
            <h1
              className={cn(
                'pointer-events-none absolute inset-x-0 top-[12svh] z-0 break-words px-4 text-center font-heading font-light leading-[0.88] tracking-tight text-balance md:top-[11svh] md:leading-[0.84]',
                editorialSize(headline.head.length + (headline.tail?.length ?? 0)),
              )}
              style={{ color: theme.ink }}
            >
              {headline.head}{' '}
              {headline.tail && (
                <em className="italic" style={{ color: theme.accent }}>
                  {headline.tail}
                </em>
              )}
            </h1>
          )}
          {bouquet('absolute inset-x-0 top-[31svh] z-10 mx-auto h-[42svh] max-w-3xl md:top-[19svh] md:h-[66svh]')}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[44%]"
            style={{ background: veil }}
          />
          <div className="relative z-20 mx-auto flex min-h-svh max-w-3xl flex-col items-center justify-end px-6 pb-10 text-center md:pb-14">
            <div className="flower-copy flex flex-col items-center">{children}</div>
          </div>
        </>
      )}
    </section>
  )
}
