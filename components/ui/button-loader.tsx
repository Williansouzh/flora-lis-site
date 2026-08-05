import { cn } from '@/lib/utils'
import {
  type ButtonLoaderStyle,
  LOADING_DEFAULTS,
} from '@/types/loading'

/**
 * Estado de espera DENTRO de um botão.
 *
 * A regra que importa é a largura: o botão não pode encolher quando o texto sai
 * — um botão que muda de tamanho no clique faz o ponteiro cair fora dele e o
 * layout ao redor pular. Por isso o rótulo original continua no fluxo, apenas
 * invisível (`opacity-0`), e o loader é sobreposto por cima.
 *
 * Uso:
 *   <button disabled={loading}>
 *     <ButtonContent loading={loading} style={buttonLoaderStyle} pendingLabel="Salvando…">
 *       Salvar aparência
 *     </ButtonContent>
 *   </button>
 */
export function ButtonContent({
  loading,
  children,
  style = LOADING_DEFAULTS.buttonLoaderStyle,
  /** Texto anunciado (e exibido, no estilo `text`) durante a espera. */
  pendingLabel = 'Enviando…',
}: {
  loading: boolean
  children: React.ReactNode
  style?: ButtonLoaderStyle
  pendingLabel?: string
}) {
  if (!loading) return <>{children}</>

  // `none`: a loja pediu só o `disabled`. O aviso para leitor de tela continua
  // — desabilitar em silêncio deixa quem não vê a tela sem saber que enviou.
  if (style === 'none') {
    return (
      <>
        {children}
        <span className="sr-only" role="status">
          {pendingLabel}
        </span>
      </>
    )
  }

  if (style === 'text') {
    return <span role="status">{pendingLabel}</span>
  }

  return (
    <span className="relative inline-flex items-center justify-center">
      {/* Fantasma: reserva a largura exata do rótulo original. */}
      <span aria-hidden className="invisible">
        {children}
      </span>
      <span
        role="status"
        aria-label={pendingLabel}
        className="absolute inset-0 flex items-center justify-center"
      >
        <ButtonLoaderMark style={style} />
      </span>
    </span>
  )
}

/** Só o desenho — para quem já tem o próprio `role="status"`. */
export function ButtonLoaderMark({
  style,
  className,
}: {
  style: ButtonLoaderStyle
  className?: string
}) {
  if (style === 'dots') {
    return (
      <span aria-hidden className={cn('btn-loader', className)}>
        <span className="btn-loader__dot" />
        <span className="btn-loader__dot" />
        <span className="btn-loader__dot" />
      </span>
    )
  }
  return <span aria-hidden className={cn('btn-loader__spinner', className)} />
}
