import { cn } from '@/lib/utils'
import {
  LOADER_ARIA_LABEL,
  type LoaderStyle,
  LOADING_DEFAULTS,
} from '@/types/loading'

/**
 * Loader temático da loja. Server component de propósito: o desenho é markup +
 * CSS, e nada aqui precisa rodar no navegador. Um spinner animado por JS
 * disputa a thread principal exatamente no momento em que ela está ocupada —
 * que é o único momento em que o spinner existe.
 *
 * Cor e ritmo chegam por custom property (`--loader-color`,
 * `--loader-duration`), emitidas por `StoreThemeStyle`. O componente não lê
 * configuração: quem escolhe o `style` é quem o renderiza.
 */
export function Loader({
  style = LOADING_DEFAULTS.loaderStyle,
  label,
  /** Texto para leitor de tela. Sempre existe, mesmo sem `label` visível. */
  ariaLabel = LOADER_ARIA_LABEL,
  size,
  className,
}: {
  style?: LoaderStyle
  /** Frase visível sob o loader. Vazio/ausente = loader silencioso. */
  label?: string
  ariaLabel?: string
  /** Sobrepõe `--loader-size` (ex.: `'1.25rem'` num bloco pequeno). */
  size?: string
  className?: string
}) {
  return (
    <div
      /*
       * `role="status"` + `aria-live="polite"` anunciam a espera sem
       * interromper o que o leitor de tela estiver lendo. O rótulo textual é
       * separado do `label` visível: "Preparando seu arranjo…" é bonito na
       * tela e vago no leitor de tela, que precisa saber que ALGO carrega.
       */
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className={cn('flora-loader', className)}
      style={size ? ({ '--loader-size': size } as React.CSSProperties) : undefined}
    >
      <LoaderMark style={style} />
      {label ? <p className="flora-loader__label">{label}</p> : null}
    </div>
  )
}

/** O desenho em si, sem semântica — reusável dentro de outro `role="status"`. */
export function LoaderMark({ style }: { style: LoaderStyle }) {
  switch (style) {
    case 'petala':
      return (
        <svg viewBox="0 0 40 40" aria-hidden className="flora-loader__petala">
          {/* Três pétalas a 120°, desenhadas com a mesma curva rotacionada. */}
          {[0, 120, 240].map((deg) => (
            <path
              key={deg}
              d="M20 20 C20 8 28 4 32 10 C36 16 28 20 20 20 Z"
              transform={`rotate(${deg} 20 20)`}
            />
          ))}
        </svg>
      )

    case 'floral':
      return (
        <svg viewBox="0 0 40 40" aria-hidden className="flora-loader__floral">
          {/* Cinco pétalas + miolo, num único path por pétala para o traço
              correr contínuo (stroke-dasharray anima o path inteiro). */}
          {[0, 72, 144, 216, 288].map((deg) => (
            <path
              key={deg}
              d="M20 20 C14 14 15 6 20 5 C25 6 26 14 20 20 Z"
              transform={`rotate(${deg} 20 20)`}
            />
          ))}
          <circle cx="20" cy="20" r="3" />
        </svg>
      )

    case 'pulso':
      return <span aria-hidden className="flora-loader__pulso" />

    case 'linha':
      return <span aria-hidden className="flora-loader__linha" />

    case 'ponto':
      return <span aria-hidden className="flora-loader__ponto" />

    case 'shimmer':
      return <span aria-hidden className="flora-loader__shimmer" />
  }
}
