import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { FieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** CPF/CNPJ de quem compra, para a nota fiscal. É diferente do documento de quem recebe, que só a transportadora exige. */
export function CheckoutBuyerDocument({
  register,
  errors,
  labels,
}: {
  register: UseFormRegister<CheckoutFormValues>
  errors: FieldErrors<CheckoutFormValues>
  labels: CheckoutLabels
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor="buyerDocument">{labels.invoice.document}</Label>
      <Input
        id="buyerDocument"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="next"
        aria-describedby="buyerDocumentHelp"
        placeholder={labels.shipping.documentPlaceholder}
        {...register('buyerDocument')}
        aria-invalid={!!errors.buyerDocument}
      />
      <p id="buyerDocumentHelp" className="text-xs text-texto-suave">{labels.invoice.documentHelp}</p>
      <FieldError message={errors.buyerDocument?.message} />
    </div>
  )
}
