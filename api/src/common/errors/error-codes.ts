/**
 * Códigos de erro da API — a parte do envelope que É CONTRATO.
 *
 * O cliente ramifica sobre `error.code`, nunca sobre `error.message`: a
 * mensagem é diagnóstico em pt-BR e pode mudar sem versionamento (ver
 * `DomainException`). O código é estável e versionado junto com `/api/v1`.
 *
 * Esta lista é declarada como enum no OpenAPI, então chega tipada ao frontend
 * por `types/generated/api-v1.d.ts` — sem pacote compartilhado, e barrada no
 * CI por `openapi:check` + `api:types:check`.
 *
 * CONVENÇÃO: `RECURSO_CONDIÇÃO`, em SCREAMING_SNAKE. É o valor que trafega na
 * wire, e é também o sufixo da chave de tradução no frontend
 * (`errors.COUPON_EXPIRED`) — manter os dois iguais evita uma função de
 * transformação no meio e mantém o grep funcionando ponta a ponta.
 *
 * NUNCA remover nem renomear um código já publicado: é quebra de contrato.
 * Um código que deixou de ser emitido pode ser marcado como obsoleto em
 * comentário, mas continua na união até a próxima versão da API.
 */

export const ERROR_CODES = [
  // ── Genéricos, derivados do status HTTP ────────────────────────────────
  // Emitidos por `errorCodeForStatus` para toda exceção ainda não migrada
  // para `DomainException`. São o piso do contrato, não o alvo.
  'VALIDATION_ERROR',
  'AUTHENTICATION_REQUIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'HTTP_ERROR',

  // ── Validação de entrada ───────────────────────────────────────────────
  'VALIDATION_FAILED',

  // ── Cupons (módulo-piloto da migração) ─────────────────────────────────
  'COUPON_NOT_FOUND',
  'COUPON_INVALID',
  'COUPON_EXPIRED',
  'COUPON_EXHAUSTED',
  'COUPON_ALREADY_USED',
  'COUPON_EMAIL_REQUIRED',
  'COUPON_PERCENT_OUT_OF_RANGE',
  'COUPON_SUBTOTAL_INVALID',
  'COUPON_MIN_ORDER_NOT_MET',
  'COUPON_CODE_TAKEN',

  // ── Painel de tradução (superadmin) ────────────────────────────────────
  // Rejeições da validação de ESCRITA de um override — ver
  // `modules/i18n/translations.validator.ts`.
  'I18N_UNSUPPORTED_LOCALE',
  'I18N_UNKNOWN_KEY',
  'I18N_INVALID_ICU',
  'I18N_PLACEHOLDER_MISMATCH',
  'I18N_HTML_NOT_ALLOWED',
  'I18N_TAG_NOT_SUPPORTED',
  'I18N_VALUE_TOO_LONG',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(value: unknown): value is ErrorCode {
  return (
    typeof value === 'string' &&
    (ERROR_CODES as readonly string[]).includes(value)
  );
}
