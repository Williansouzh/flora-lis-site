import { apiFetch } from '@/lib/api/client'

export interface StorageReserveResult {
  status: 'ok' | 'needs-init' | 'exceeded'
  usedBytes: number
  quotaBytes: number
}

/**
 * Contador de storage por loja na API. Substitui a listagem O(n) de objetos a
 * cada upload por uma reserva atômica contra um contador persistido.
 */
export const storageRepository = {
  /**
   * Reserva `bytes` da quota. `seedUsedBytes` só é enviado quando a reserva
   * anterior respondeu `needs-init` (semeia o contador com o uso real medido).
   */
  reserve(bytes: number, seedUsedBytes?: number): Promise<StorageReserveResult> {
    return apiFetch<StorageReserveResult>('/storage/reserve', {
      method: 'POST',
      body: seedUsedBytes === undefined ? { bytes } : { bytes, seedUsedBytes },
      auth: 'admin',
    })
  },

  /** Devolve bytes ao contador quando a escrita no storage falha após a reserva. */
  release(bytes: number): Promise<{ usedBytes: number }> {
    return apiFetch<{ usedBytes: number }>('/storage/release', {
      method: 'POST',
      body: { bytes },
      auth: 'admin',
    })
  },
}
