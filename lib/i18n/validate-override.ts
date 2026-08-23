import 'server-only'
import { ApiError } from '@/lib/api/client'
import { baselineMessages } from './baseline'
import { icuPlaceholders, placeholderDiff } from './icu'

/**
 * As validações que DEPENDEM do texto original.
 *
 * Vivem aqui, e não na API, porque o baseline vive no frontend — ver o
 * cabeçalho de `api/src/modules/i18n/translations.service.ts`. A API valida
 * o que pode saber sozinha; isto é o portão principal.
 */

/**
 * Devolve o texto do baseline, ou lança com o código que o painel traduz.
 *
 * A checagem de placeholders é a que mais importa: a LEITURA nunca lança, e o
 * fallback renderiza a chave — então uma mensagem com `{qty}` onde o original
 * diz `{count}` chegaria ao usuário como `{qty}` literal, sem nada avisar.
 */
export function assertTranslatable(key: string, value: string): string {
  const baseline = baselineMessages()[key]

  if (baseline === undefined) {
    throw new ApiError(422, 'I18N_UNKNOWN_KEY', 'Chave inexistente.', { key })
  }

  try {
    icuPlaceholders(value)
  } catch {
    throw new ApiError(422, 'I18N_INVALID_ICU', 'ICU inválido.', { key })
  }

  const { missing, unexpected } = placeholderDiff(baseline, value)

  if (missing.length || unexpected.length) {
    throw new ApiError(
      422,
      'I18N_PLACEHOLDER_MISMATCH',
      'Placeholders divergem do texto original.',
      { key, missing: missing.join(', '), unexpected: unexpected.join(', ') },
    )
  }

  return baseline
}
