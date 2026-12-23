import { useRef, useState } from 'react'
import type { UseFormSetValue } from 'react-hook-form'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { BRAZILIAN_STATES } from '@/lib/constants'

interface CepLookupResponse {
  street: string
  neighborhood: string
  city: string
  state: string
  error?: string
}

export interface ZoneQuote {
  fee: number
  zoneName: string | null
}

/**
 * Auto-fill de CEP via proxy próprio (o navegador não chama o ViaCEP) e
 * cotação de frete por zona em paralelo. O ref deduplica lookups do mesmo CEP;
 * falha o limpa, para que repetir o CEP tente de novo.
 */
export function useCepLookup(setValue: UseFormSetValue<CheckoutFormValues>) {
  const [cepLoading, setCepLoading] = useState(false)
  const [cepError, setCepError] = useState<string | null>(null)
  // Frete por zona: cotado pelo CEP; null = ainda sem CEP (taxa padrão).
  const [zoneQuote, setZoneQuote] = useState<ZoneQuote | null>(null)
  const cepRef = useRef<string>('')

  async function lookupCep(raw: string) {
    const cep = raw.replace(/\D/g, '')
    if (cep.length !== 8 || cep === cepRef.current) return
    cepRef.current = cep
    setCepLoading(true)
    setCepError(null)

    // Cotação de frete — best-effort, em paralelo à consulta de endereço.
    void fetch(`/api/delivery-zones/quote?cep=${cep}`, { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((quote: ZoneQuote | null) => {
        if (quote && typeof quote.fee === 'number') setZoneQuote(quote)
      })
      .catch(() => {})

    try {
      const res = await fetch(`/api/address/cep?cep=${cep}`, {
        signal: AbortSignal.timeout(5000),
      })
      const data = (await res.json()) as CepLookupResponse
      if (!res.ok) {
        cepRef.current = ''
        setCepError(data.error ?? 'Não foi possível consultar o CEP.')
        return
      }
      if (data.street) setValue('address.street', data.street)
      if (data.neighborhood) setValue('address.neighborhood', data.neighborhood)
      if (data.city) setValue('address.city', data.city)
      if (data.state) {
        setValue(
          'address.state',
          data.state as (typeof BRAZILIAN_STATES)[number],
        )
      }
    } catch {
      cepRef.current = ''
      setCepError('Não foi possível consultar o CEP.')
    } finally {
      setCepLoading(false)
    }
  }

  return { cepLoading, cepError, zoneQuote, lookupCep }
}
