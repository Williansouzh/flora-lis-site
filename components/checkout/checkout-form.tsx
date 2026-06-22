'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'
import { checkoutSchema, type CheckoutFormValues } from '@/lib/validations/checkout'
import { useCartStore } from '@/store/cart-store'
import { BRAZILIAN_STATES } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/select'
import { FieldError } from '@/components/ui/field-error'

export function CheckoutForm() {
  const router = useRouter()
  const items = useCartStore((s) => s.items)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { address: { state: 'SP' } },
  })

  async function onSubmit(values: CheckoutFormValues) {
    setServerError(null)
    if (items.length === 0) {
      setServerError('Seu carrinho está vazio.')
      return
    }

    const payload = {
      ...values,
      items: items.map((item) => ({
        productId: item.productId,
        name: item.name,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      })),
    }

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setServerError(data.error ?? 'Não foi possível concluir o pedido.')
        return
      }
      const token = encodeURIComponent(data.order.accessToken ?? '')
      router.push(`/checkout/sucesso/${data.order.id}?token=${token}`)
    } catch {
      setServerError('Erro de conexão. Tente novamente.')
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-8" noValidate>
      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Seus dados</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customerName">Nome completo</Label>
            <Input id="customerName" {...register('customerName')} aria-invalid={!!errors.customerName} />
            <FieldError message={errors.customerName?.message} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customerPhone">WhatsApp / Telefone</Label>
            <Input id="customerPhone" placeholder="(11) 99999-9999" {...register('customerPhone')} aria-invalid={!!errors.customerPhone} />
            <FieldError message={errors.customerPhone?.message} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <Label htmlFor="deliveryDate">Data de entrega desejada</Label>
          <Input id="deliveryDate" type="date" {...register('deliveryDate')} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Endereço de entrega</legend>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="recipientName">Quem vai receber</Label>
          <Input id="recipientName" {...register('address.recipientName')} aria-invalid={!!errors.address?.recipientName} />
          <FieldError message={errors.address?.recipientName?.message} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="street">Rua / Logradouro</Label>
            <Input id="street" {...register('address.street')} aria-invalid={!!errors.address?.street} />
            <FieldError message={errors.address?.street?.message} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="number">Número</Label>
            <Input id="number" {...register('address.number')} aria-invalid={!!errors.address?.number} />
            <FieldError message={errors.address?.number?.message} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="complement">Complemento (opcional)</Label>
            <Input id="complement" {...register('address.complement')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="neighborhood">Bairro</Label>
            <Input id="neighborhood" {...register('address.neighborhood')} aria-invalid={!!errors.address?.neighborhood} />
            <FieldError message={errors.address?.neighborhood?.message} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-6">
          <div className="flex flex-col gap-1.5 sm:col-span-3">
            <Label htmlFor="city">Cidade</Label>
            <Input id="city" {...register('address.city')} aria-invalid={!!errors.address?.city} />
            <FieldError message={errors.address?.city?.message} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-1">
            <Label htmlFor="state">UF</Label>
            <NativeSelect id="state" {...register('address.state')}>
              {BRAZILIAN_STATES.map((uf) => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </NativeSelect>
            <FieldError message={errors.address?.state?.message} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="zipCode">CEP</Label>
            <Input id="zipCode" placeholder="00000-000" {...register('address.zipCode')} aria-invalid={!!errors.address?.zipCode} />
            <FieldError message={errors.address?.zipCode?.message} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="deliveryNotes">Observações para entrega (opcional)</Label>
          <Textarea id="deliveryNotes" rows={3} placeholder="Ponto de referência, recado no cartão, etc." {...register('address.deliveryNotes')} />
        </div>
      </fieldset>

      {serverError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full sm:w-auto">
        {isSubmitting && <LoaderCircle className="size-4 animate-spin" />}
        Revisar e gerar Pix
      </Button>
    </form>
  )
}
