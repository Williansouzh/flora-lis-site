import type { ErrorEvent } from '@sentry/nextjs'

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-admin-csrf',
])

/**
 * Defesa adicional ao `sendDefaultPii: false`: remove query/fragmento e
 * credenciais caso uma integração futura adicione esses campos ao evento.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request?.url) {
    try {
      const url = new URL(event.request.url, 'https://sentry.invalid')
      event.request.url =
        url.origin === 'https://sentry.invalid'
          ? url.pathname
          : `${url.origin}${url.pathname}`
    } catch {
      event.request.url = event.request.url.split(/[?#]/, 1)[0]
    }
  }

  if (event.request?.headers) {
    event.request.headers = Object.fromEntries(
      Object.entries(event.request.headers).filter(
        ([name]) => !SENSITIVE_HEADERS.has(name.toLowerCase()),
      ),
    )
  }

  delete event.request?.cookies
  delete event.request?.data
  return event
}
