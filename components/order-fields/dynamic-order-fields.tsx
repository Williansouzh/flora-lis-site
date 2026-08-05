'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { FieldError } from '@/components/ui/field-error'
import {
  enabledOrderFields,
  orderFieldName,
  type OrderFieldConfig,
  type OrderFieldInput,
} from '@/types/order-fields'

/**
 * Renderiza os campos extras que a loja ligou. Um componente só para o
 * checkout da vitrine e para o PDV.
 *
 * É deliberado: os dois lados montam o MESMO pedido, e uma segunda
 * implementação divergiria no primeiro campo novo — o site perguntaria a
 * religião do falecido e o PDV, não. Controlado (`values` + `onChange`) porque
 * é o único contrato que os dois donos de estado — react-hook-form no
 * checkout, zustand no PDV — conseguem satisfazer sem adaptador.
 *
 * Grupos "operacionais" (regra da equipe, como exigir foto na entrega) não
 * têm entrada e não aparecem aqui.
 */
export function DynamicOrderFields({
  configs,
  values,
  errors,
  onChange,
  idPrefix = 'extra',
}: {
  configs?: OrderFieldConfig[]
  values: Record<string, string>
  /** Mensagens por nome de campo (vazio = sem erro). */
  errors?: Record<string, string>
  onChange: (name: string, value: string) => void
  /** Prefixo dos ids — o PDV e o checkout podem coexistir na mesma página. */
  idPrefix?: string
}) {
  const groups = enabledOrderFields(configs).filter(
    ({ group }) => !group.operational && group.inputs.length > 0,
  )
  if (groups.length === 0) return null

  return (
    <>
      {groups.map(({ group, required }) => (
        <fieldset key={group.key} className="flex flex-col gap-4">
          <legend className="font-serif text-xl text-vinho">
            {group.label}
            {required && (
              <span className="ml-2 align-middle text-xs font-normal uppercase tracking-wider text-muted-foreground">
                obrigatório
              </span>
            )}
          </legend>
          <p className="-mt-2 text-sm text-muted-foreground">{group.hint}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {group.inputs.map((input, index) => {
              const name = orderFieldName(group.key, input.name)
              const id = `${idPrefix}-${name}`
              return (
                <div
                  key={name}
                  className={input.wide ? 'sm:col-span-2' : undefined}
                >
                  <Label htmlFor={id}>
                    {input.label}
                    {/* Só a primeira pergunta do grupo é exigida — ver
                        `missingRequiredOrderFields`. */}
                    {required && index === 0 && ' *'}
                  </Label>
                  <FieldControl
                    id={id}
                    input={input}
                    value={values[name] ?? ''}
                    invalid={Boolean(errors?.[name])}
                    onChange={(value) => onChange(name, value)}
                  />
                  <FieldError message={errors?.[name]} />
                </div>
              )
            })}
          </div>
        </fieldset>
      ))}
    </>
  )
}

function FieldControl({
  id,
  input,
  value,
  invalid,
  onChange,
}: {
  id: string
  input: OrderFieldInput
  value: string
  invalid: boolean
  onChange: (value: string) => void
}) {
  const shared = {
    id,
    value,
    'aria-invalid': invalid,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => onChange(event.target.value),
  }

  if (input.type === 'textarea') {
    return (
      <Textarea
        {...shared}
        rows={3}
        maxLength={input.maxLength}
        placeholder={input.placeholder}
        className="mt-1.5"
      />
    )
  }

  if (input.type === 'select') {
    return (
      <div className="mt-1.5">
        <Select {...shared}>
          <option value="">Selecione…</option>
          {input.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>
    )
  }

  return (
    <Input
      {...shared}
      type={input.type}
      maxLength={input.maxLength}
      placeholder={input.placeholder}
      className="mt-1.5"
    />
  )
}
