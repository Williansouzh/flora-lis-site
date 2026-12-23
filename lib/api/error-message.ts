import type { ApiError } from '@/lib/api/client'

/** Quantos motivos cabem num aviso de tela. */
const MAX_REASONS = 3

/**
 * Texto do erro da API para mostrar na tela. Em erro de validação a mensagem é
 * sempre "Dados inválidos."; o motivo vem em `issues`. Erro de leitura do JSON
 * fica de fora: é texto interno do servidor, em inglês.
 */
export function apiErrorMessage(error: Pick<ApiError, 'message' | 'code' | 'issues'>): string {
  if (error.code !== 'VALIDATION_ERROR' || !Array.isArray(error.issues)) return error.message
  const reasons = error.issues.filter(
    (issue): issue is string =>
      typeof issue === 'string' && issue.trim() !== '' && !/^The |\$\./.test(issue),
  )
  return reasons.slice(0, MAX_REASONS).join(' ') || error.message
}
