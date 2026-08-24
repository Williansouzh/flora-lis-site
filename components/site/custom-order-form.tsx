'use client'

import { useState } from 'react'
import type { CustomOrderLabels } from '@/lib/i18n/server-labels'
import { useController, useForm, type Control } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, LoaderCircle, MessageCircle } from 'lucide-react'
import {
  customOrderRequestSchema,
  type CustomOrderRequestValues,
} from '@/lib/validations/custom-order'
import {
  CUSTOM_ORDER_BUDGET_RANGES,
  CUSTOM_ORDER_COLOR_PALETTES,
  CUSTOM_ORDER_CONTAINERS,
  CUSTOM_ORDER_FLOWER_PREFERENCES,
  CUSTOM_ORDER_OCCASIONS,
  CUSTOM_ORDER_SIZES,
  type CustomOrderColorPalette,
  type CustomOrderFlowerPreference,
} from '@/types/custom-order'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { FieldError } from '@/components/ui/field-error'

function ChipToggleGroup<T extends string>({
  control,
  name,
  options,
  labels,
}: {
  control: Control<CustomOrderRequestValues>
  name: 'colorPalette' | 'flowerPreferences'
  options: readonly T[]
  labels: Record<T, string>
}) {
  const { field } = useController({ control, name })
  const value = (field.value as T[] | undefined) ?? []

  function toggle(option: T) {
    field.onChange(
      value.includes(option)
        ? value.filter((v) => v !== option)
        : [...value, option],
    )
  }

  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((option) => {
        const active = value.includes(option)
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(option)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
              active
                ? 'border-vinho bg-vinho text-creme'
                : 'border-border bg-card text-texto-suave hover:border-vinho/40'
            }`}
          >
            {labels[option]}
          </button>
        )
      })}
    </div>
  )
}

export function CustomOrderForm({
  whatsappNumber,
  labels,
}: {
  whatsappNumber?: string
  /*
   * Rótulos resolvidos no SERVIDOR. Este formulário é client (react-hook-form),
   * e um hook de i18n aqui traria o runtime ICU de volta ao bundle da vitrine
   * — ver `lib/i18n/server-labels`.
   */
  labels: CustomOrderLabels
}) {
  const [done, setDone] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const whatsapp = (whatsappNumber ?? '').replace(/\D/g, '')

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomOrderRequestValues>({
    resolver: zodResolver(customOrderRequestSchema),
    defaultValues: { colorPalette: [], flowerPreferences: [] },
  })

  async function onSubmit(values: CustomOrderRequestValues) {
    setServerError(null)
    try {
      const res = await fetch('/api/custom-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          customerEmail: values.customerEmail || undefined,
          occasion: values.occasion || undefined,
          ribbon: values.ribbon || undefined,
          cardMessage: values.cardMessage || undefined,
          budgetRange: values.budgetRange || undefined,
          desiredDate: values.desiredDate || undefined,
          notes: values.notes || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setServerError(data.error ?? 'Não foi possível enviar sua solicitação.')
        return
      }
      setDone(true)
    } catch {
      setServerError('Erro de conexão. Tente novamente.')
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-rosa-suave">
          <Check className="size-6 text-vinho" />
        </div>
        <p className="font-heading text-xl text-vinho">{labels.form.success}</p>
        <p className="max-w-md text-sm text-texto-suave">
          Nossa equipe vai montar um orçamento para a sua cesta e entra em
          contato pelo telefone informado em breve.
        </p>
        {whatsapp && (
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-musgo hover:underline"
          >
            <MessageCircle className="size-4" />
            Prefere adiantar pelo WhatsApp?
          </a>
        )}
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-6 rounded-xl border border-border bg-card p-6 md:p-8"
      noValidate
    >
      <div>
        <h3 className="font-heading text-2xl text-vinho">
          {labels.form.title}
        </h3>
        <p className="mt-1 text-sm text-texto-suave">
          Conte como você imagina e nós montamos um orçamento personalizado —
          sem compromisso.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-name">{labels.form.name}</Label>
          <Input
            id="co-name"
            {...register('customerName')}
            aria-invalid={!!errors.customerName}
          />
          <FieldError message={errors.customerName?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-phone">{labels.form.phone}</Label>
          <Input
            id="co-phone"
            placeholder={labels.form.phonePlaceholder}
            {...register('customerPhone')}
            aria-invalid={!!errors.customerPhone}
          />
          <FieldError message={errors.customerPhone?.message} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="co-email">{labels.form.email}</Label>
        <Input
          id="co-email"
          type="email"
          {...register('customerEmail')}
          aria-invalid={!!errors.customerEmail}
        />
        <FieldError message={errors.customerEmail?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-occasion">{labels.form.occasion}</Label>
          <Select id="co-occasion" {...register('occasion')} defaultValue="">
            <option value="">{labels.form.occasionNone}</option>
            {CUSTOM_ORDER_OCCASIONS.map((o) => (
              <option key={o} value={o}>
                {labels.occasion[o]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-container">{labels.form.container}</Label>
          <Select
            id="co-container"
            {...register('containerType')}
            defaultValue=""
            aria-invalid={!!errors.containerType}
          >
            <option value="" disabled>
              {labels.form.choose}
            </option>
            {CUSTOM_ORDER_CONTAINERS.map((c) => (
              <option key={c} value={c}>
                {labels.container[c]}
              </option>
            ))}
          </Select>
          <FieldError message={errors.containerType?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-size">{labels.form.size}</Label>
          <Select
            id="co-size"
            {...register('size')}
            defaultValue=""
            aria-invalid={!!errors.size}
          >
            <option value="" disabled>
              {labels.form.choose}
            </option>
            {CUSTOM_ORDER_SIZES.map((s) => (
              <option key={s} value={s}>
                {labels.size[s]}
              </option>
            ))}
          </Select>
          <FieldError message={errors.size?.message} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>{labels.form.palette}</Label>
        <ChipToggleGroup<CustomOrderColorPalette>
          control={control}
          name="colorPalette"
          options={CUSTOM_ORDER_COLOR_PALETTES}
          labels={labels.colorPalette}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label>{labels.form.flowers}</Label>
        <ChipToggleGroup<CustomOrderFlowerPreference>
          control={control}
          name="flowerPreferences"
          options={CUSTOM_ORDER_FLOWER_PREFERENCES}
          labels={labels.flowerPreference}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-ribbon">{labels.form.ribbon}</Label>
          <Input
            id="co-ribbon"
            placeholder={labels.form.ribbonPlaceholder}
            {...register('ribbon')}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-budget">{labels.form.budget}</Label>
          <Select id="co-budget" {...register('budgetRange')} defaultValue="">
            <option value="">{labels.form.budgetUnknown}</option>
            {CUSTOM_ORDER_BUDGET_RANGES.map((b) => (
              <option key={b} value={b}>
                {labels.budget[b]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="co-date">{labels.form.date}</Label>
        <Input id="co-date" type="date" {...register('desiredDate')} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="co-card">{labels.form.cardMessage}</Label>
        <Textarea id="co-card" rows={2} {...register('cardMessage')} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="co-notes">{labels.form.notes}</Label>
        <Textarea id="co-notes" rows={3} {...register('notes')} />
      </div>

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting && <LoaderCircle className="size-4 animate-spin" />}
        Pedir orçamento
      </Button>
    </form>
  )
}
