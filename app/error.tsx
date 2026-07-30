'use client'

import { useEffect } from 'react'
import { ErrorPage } from '@/components/site/error/error-page'

/**
 * Error boundary global (segmentos abaixo da raiz). Client component, como o
 * Next exige. Deriva o código HTTP do erro quando presente (`status`), senão
 * 500; passa o `digest` do Next para o rodapé (rastreio de suporte).
 */
export default function GlobalRouteError({
  error,
}: {
  error: Error & { digest?: string; status?: number }
  reset: () => void
}) {
  useEffect(() => {
    // Sentry/observabilidade já capturam no boundary; log local ajuda em dev.
    console.error(error)
  }, [error])

  const code = typeof error?.status === 'number' ? error.status : 500

  return <ErrorPage type="500" code={code} digest={error?.digest} />
}
