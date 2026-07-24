import * as Sentry from '@sentry/nextjs'

/**
 * Entry point oficial de observabilidade do Next 16. Cada runtime carrega
 * somente sua configuração; o hook captura também erros de Server Components,
 * Route Handlers, Server Actions e Proxy.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config')
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}

export const onRequestError = Sentry.captureRequestError
