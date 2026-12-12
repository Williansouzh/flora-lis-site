'use client'

import * as React from 'react'
import { LoaderCircle, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAddressLookup, type LookedUpAddress } from '@/hooks/use-address-lookup'

export interface InputCEPProps {
  id?: string
  name?: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  /**
   * Chamado com o endereço encontrado assim que os 8 dígitos são válidos.
   * Omitido = só a máscara, sem consultar o ViaCEP — para CEP que não é um
   * endereço a preencher (ex.: início/fim de uma faixa de zona de entrega).
   */
  onResolved?: (address: LookedUpAddress) => void
  disabled?: boolean
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

function maskCep(digits: string): string {
  const d = digits.slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}

/**
 * CEP com máscara e busca automática de endereço (ViaCEP via proxy próprio).
 * Assim que o 8º dígito é digitado, dispara `onResolved` — o formulário
 * decide o que fazer com rua/bairro/cidade/UF (RHF `setValue` de outros
 * campos, normalmente).
 */
export const InputCEP = React.forwardRef<HTMLInputElement, InputCEPProps>(
  function InputCEP({ value, onChange, onBlur, onResolved, disabled, className, ...aria }, ref) {
    const { loading, error, lookup } = useAddressLookup(onResolved ?? (() => {}))

    function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
      const digits = event.target.value.replace(/\D/g, '')
      const masked = maskCep(digits)
      onChange(masked)
      if (onResolved && digits.length === 8) void lookup(digits)
    }

    return (
      <div>
        <div className="relative">
          <MapPin className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            ref={ref}
            type="text"
            inputMode="numeric"
            data-slot="input"
            value={value}
            onChange={handleChange}
            onBlur={onBlur}
            disabled={disabled}
            placeholder="00000-000"
            className={cn(
              'flex h-11 w-full rounded-lg border border-input bg-card py-2 pl-10 pr-9 text-base sm:text-sm text-foreground shadow-sm transition-colors',
              'placeholder:text-muted-foreground',
              'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20',
              className,
            )}
            {...aria}
          />
          {loading && (
            <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        {error && <p role="alert" className="mt-1.5 text-xs text-destructive">{error}</p>}
      </div>
    )
  },
)
