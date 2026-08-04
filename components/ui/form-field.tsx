import * as React from 'react'
import { AlertCircle, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'

export interface FormFieldProps {
  /** Ligado ao `id` do input via `htmlFor`/`aria-describedby`. */
  id: string
  label: string
  /** Texto de apoio, some quando `error` está presente. */
  helper?: string
  error?: string
  required?: boolean
  /** Marca visualmente como válido (borda/ícone verdes) após o campo ser tocado. */
  valid?: boolean
  className?: string
  children: React.ReactNode
}

/**
 * Wrapper padrão de campo de formulário: label sempre visível, texto de
 * apoio, erro inline com ícone e indicador de sucesso sutil. Centraliza o
 * `aria-describedby`/`aria-invalid` para que o input filho só precise do
 * `id` — evita repetir esse bloco em cada formulário do painel.
 */
export function FormField({
  id,
  label,
  helper,
  error,
  required,
  valid,
  className,
  children,
}: FormFieldProps) {
  const helperId = helper ? `${id}-helper` : undefined
  const errorId = error ? `${id}-error` : undefined

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="mb-1.5 flex items-center gap-1">
          {label}
          {required && (
            <span className="text-destructive" aria-hidden="true">*</span>
          )}
        </Label>
        {valid && !error && (
          <Check className="mb-1.5 size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
        )}
      </div>

      <div
        // Propaga aria-invalid/aria-describedby para o único filho (input,
        // select, textarea ou componente customizado) via clonagem — assim o
        // consumidor só passa `id`, sem repetir os atributos de acessibilidade.
      >
        {React.isValidElement(children)
          ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
              id,
              'aria-invalid': Boolean(error),
              'aria-describedby': [errorId, helperId].filter(Boolean).join(' ') || undefined,
            })
          : children}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 flex items-start gap-1 text-xs text-destructive">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : helper ? (
        <p id={helperId} className="mt-1.5 text-xs text-muted-foreground">{helper}</p>
      ) : null}
    </div>
  )
}
