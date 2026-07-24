'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen items-center justify-center bg-[#fffaf6] px-6 text-[#33251f]">
        <main className="max-w-md text-center">
          <p className="text-sm uppercase tracking-[0.2em] text-[#8b6554]">
            Flora & Lis
          </p>
          <h1 className="mt-3 text-3xl font-semibold">
            Não conseguimos abrir esta página
          </h1>
          <p className="mt-4 text-base text-[#684d41]">
            O erro foi registrado. Tente novamente; se continuar, volte em
            alguns minutos.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 min-h-11 rounded-full bg-[#6f4939] px-6 py-3 font-medium text-white"
          >
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  )
}
