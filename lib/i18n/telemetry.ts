import * as Sentry from '@sentry/nextjs'

/**
 * Observabilidade de i18n.
 *
 * Chave ausente é o evento comum e esperado durante a migração — contá-lo
 * inteiro e amostrar o envio ao Sentry evita transformar uma tradução pendente
 * numa enxurrada de eventos. Erro de ICU é raro e sempre reportado: não
 * deveria passar do gate de CI nem da validação de escrita do painel.
 */

/** Amostra do envio ao Sentry para chave ausente. */
const MISSING_MESSAGE_SAMPLE_RATE = 0.01

const counters = new Map<string, number>()

export function recordI18nError(code: string, message: string): void {
  counters.set(code, (counters.get(code) ?? 0) + 1)

  if (code === 'MISSING_MESSAGE') {
    if (Math.random() < MISSING_MESSAGE_SAMPLE_RATE) {
      Sentry.captureMessage(`i18n: ${message}`, {
        level: 'warning',
        tags: { area: 'i18n', i18n_error: code },
      })
    }
    return
  }

  Sentry.captureMessage(`i18n: ${message}`, {
    level: 'error',
    tags: { area: 'i18n', i18n_error: code },
  })
}

/** Snapshot dos contadores — consumido pelo endpoint de métricas. */
export function i18nErrorCounts(): Record<string, number> {
  return Object.fromEntries(counters)
}
