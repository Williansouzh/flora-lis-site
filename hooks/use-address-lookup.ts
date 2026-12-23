'use client'

import { useRef, useState } from 'react'

export interface LookedUpAddress {
  street: string
  neighborhood: string
  city: string
  state: string
}

interface CepLookupResponse extends Partial<LookedUpAddress> {
  error?: string
}

/**
 * Busca de endereço por CEP via `/api/address/cep` (o navegador nunca chama o
 * ViaCEP direto). Genérico por design: recebe um callback em vez de um
 * `setValue` do React Hook Form, então serve tanto o checkout quanto
 * qualquer formulário do painel (cliente, zona de entrega, dados fiscais).
 * O `use-cep-lookup` do checkout é o caso mais antigo e específico — este
 * hook é a versão reutilizável para os demais formulários.
 */
export function useAddressLookup(onResolved: (address: LookedUpAddress) => void) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastCep = useRef<string>('')

  async function lookup(raw: string) {
    const cep = raw.replace(/\D/g, '')
    if (cep.length !== 8 || cep === lastCep.current) return
    lastCep.current = cep
    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/address/cep?cep=${cep}`, {
        signal: AbortSignal.timeout(5000),
      })
      const data = (await res.json()) as CepLookupResponse
      // CEP único de cidade pequena vem sem rua: ainda vale pela cidade e UF.
      if (!res.ok || !data.city) {
        lastCep.current = ''
        setError(data.error ?? 'CEP não encontrado.')
        return
      }
      onResolved({
        street: data.street ?? '',
        neighborhood: data.neighborhood ?? '',
        city: data.city ?? '',
        state: data.state ?? '',
      })
    } catch {
      lastCep.current = '' // repetir o CEP tenta de novo
      setError('Não foi possível consultar o CEP.')
    } finally {
      setLoading(false)
    }
  }

  return { loading, error, lookup }
}
