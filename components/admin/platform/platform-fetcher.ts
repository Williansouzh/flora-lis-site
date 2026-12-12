import { adminFetch } from '@/lib/api/admin-fetch'

/** Resposta de erro da rota de plataforma: o painel mostra o motivo em vez de uma lista vazia. */
export class PlatformLoadError extends Error {
  constructor(public readonly status: number) {
    super(`HTTP ${status}`)
    this.name = 'PlatformLoadError'
  }
}

export const platformFetcher = async (url: string) => {
  const response = await adminFetch(url)
  if (!response.ok) throw new PlatformLoadError(response.status)
  return response.json()
}

/** Status HTTP de uma falha de carga (0 = rede/desconhecido). */
export function loadErrorStatus(error: unknown): number {
  if (error instanceof PlatformLoadError) return error.status
  if (typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number') {
    return error.status
  }
  return 0
}
