import { ErrorIllustration } from './error-illustration'
import { ErrorActions } from './error-actions'

interface ErrorPageProps {
  type: '404' | '500'
  /** Código HTTP para o tipo 500 (500, 502, 503…). Default 500. */
  code?: string | number
  /** Identificador do erro (Next `digest`) — ajuda o suporte a rastrear. */
  digest?: string
}

const COPY = {
  '404': {
    title: 'Esta página murmurou e não abriu',
    subtitle:
      'Como uma flor que não vingou, o endereço que você procura não floresceu por aqui. Talvez tenha mudado de canteiro — ou nunca tenha existido.',
  },
  '500': {
    title: 'Algo quebrou por aqui',
    subtitle:
      'Algo se partiu nos bastidores enquanto preparávamos seu arranjo. Nossa equipe já foi avisada e está cuidando disso. Tente de novo em instantes.',
  },
} as const

const primaryColor = 'var(--color-primary, #2D5016)'

/**
 * Layout comum das páginas de erro (404 e 500), consumido tanto por
 * `not-found.tsx` quanto por `error.tsx`. Fundo warm off-white com gradientes
 * radiais sutis, marca-d'água do código, ilustração animada, título poético e
 * CTAs. Para o 500, mostra badge + rodapé com código e horário (para suporte).
 */
export function ErrorPage({ type, code, digest }: ErrorPageProps) {
  const is404 = type === '404'
  const displayCode = is404 ? '404' : String(code ?? 500)
  const { title, subtitle } = COPY[type]

  return (
    <main
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-16 text-center"
      style={{
        backgroundColor: '#FAFAF8',
        backgroundImage:
          'radial-gradient(55% 45% at 18% 12%, color-mix(in srgb, var(--color-primary, #2D5016) 7%, transparent), transparent 70%), radial-gradient(45% 42% at 85% 88%, color-mix(in srgb, var(--color-primary, #2D5016) 5%, transparent), transparent 70%)',
      }}
    >
      <div className="relative flex w-full max-w-lg flex-col items-center">
        {/* Marca-d'água do código — decorativa, atrás do conteúdo. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 select-none font-serif text-[96px] leading-none md:text-[180px]"
          style={{ color: 'color-mix(in srgb, var(--color-primary, #2D5016) 15%, transparent)' }}
        >
          {displayCode}
        </span>

        <div className="relative flex flex-col items-center gap-6">
          <ErrorIllustration type={type} />

          {!is404 && (
            <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700">
              <span className="size-1.5 rounded-full bg-red-500" aria-hidden="true" />
              Erro interno do servidor
            </span>
          )}

          <div className="flex flex-col items-center gap-3">
            <h1
              className="text-balance font-serif text-2xl md:text-3xl"
              style={{ color: primaryColor }}
            >
              {title}
            </h1>
            <p className="max-w-md text-pretty font-sans text-[0.95rem] leading-relaxed text-[#6b5d54]">
              {subtitle}
            </p>
          </div>

          <ErrorActions type={type} />

          {!is404 && (
            <footer className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 font-sans text-xs text-[#6b5d54]">
              <span className="font-medium">Erro {displayCode}</span>
              {digest && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{digest}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <time>
                {new Intl.DateTimeFormat('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'medium',
                }).format(new Date())}
              </time>
            </footer>
          )}
        </div>
      </div>
    </main>
  )
}
