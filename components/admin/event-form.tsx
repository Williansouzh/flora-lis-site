'use client'

import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCurrency } from '@/components/ui/input-currency'
import { ToggleField } from '@/components/ui/toggle-field'
import { ProductImageField } from '@/components/admin/product-image-field'
import { eventSchema, type EventFormValues } from '@/lib/validations/event'
import type { FloriEvent } from '@/types/event'

interface EventFormProps {
  event?: FloriEvent | null
  onSubmit: (values: EventFormValues) => Promise<void>
  submitting: boolean
}

export function EventForm({ event, onSubmit, submitting }: EventFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: event
      ? {
          title: event.title,
          slug: event.slug,
          shortDescription: event.shortDescription,
          description: event.description,
          date: event.date.slice(0, 16),
          location: event.location,
          image: event.image,
          price: event.price / 100,
          capacity: event.capacity,
          isActive: event.isActive,
        }
      : {
          isActive: true,
          price: 0,
          capacity: 10,
          image: '/images/events/workshop-outono.png',
        },
  })

  // `useWatch` (e não `watch`): compatível com o React Compiler.
  const image = useWatch({ control, name: 'image' })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <Label htmlFor="title">Título</Label>
        <Input id="title" {...register('title')} />
        <FieldError message={errors.title?.message} />
      </div>

      <div>
        <Label htmlFor="shortDescription">Resumo</Label>
        <Input id="shortDescription" {...register('shortDescription')} />
        <FieldError message={errors.shortDescription?.message} />
      </div>

      <div>
        <Label htmlFor="description">Descrição completa</Label>
        <Textarea id="description" rows={3} {...register('description')} />
        <FieldError message={errors.description?.message} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="date">Data e hora</Label>
          <Input id="date" type="datetime-local" {...register('date')} />
          <FieldError message={errors.date?.message} />
        </div>
        <div>
          <Label htmlFor="location">Local</Label>
          <Input id="location" {...register('location')} />
          <FieldError message={errors.location?.message} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="price">Preço (R$)</Label>
          <Input
            id="price"
            type="number"
            step="0.01"
            {...register('price', { valueAsNumber: true })}
          />
          <FieldError message={errors.price?.message} />
        </div>
        <div>
          <Label htmlFor="capacity">Capacidade</Label>
          <Input
            id="capacity"
            type="number"
            {...register('capacity', { valueAsNumber: true })}
          />
          <FieldError message={errors.capacity?.message} />
        </div>
      </div>

      <ProductImageField
        value={image}
        onChange={(url) => setValue('image', url, { shouldValidate: true })}
        error={errors.image?.message}
      />

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...register('isActive')} className="size-4" />
        Ativo (visível no site)
      </label>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          {event ? 'Salvar alterações' : 'Criar evento'}
        </Button>
      </div>
    </form>
  )
}
