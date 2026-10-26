'use client'

import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslations } from 'next-intl'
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
import {
  eventSchema,
  type EventFormInput,
  type EventFormValues,
} from '@/lib/validations/event'
import type { FloriEvent } from '@/types/event'

interface EventFormProps {
  event?: FloriEvent | null
  onSubmit: (values: EventFormValues) => Promise<void>
  submitting: boolean
}

export function EventForm({ event, onSubmit, submitting }: EventFormProps) {
  const tm = useTranslations('admin.events')
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<EventFormInput, unknown, EventFormValues>({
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
          price: event.price,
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
  const isActive = useWatch({ control, name: 'isActive' })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <FormSection title={tm('info')}>
        <FormGrid>
          <FormGridItem span={12}>
            <FormField id="title" label={tm('title')} required error={errors.title?.message}>
              <Input {...register('title')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={12}>
            <FormField id="shortDescription" label={tm('summary')} required error={errors.shortDescription?.message}>
              <Input {...register('shortDescription')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={12}>
            <FormField id="description" label={tm('description')} required error={errors.description?.message}>
              <Textarea rows={3} {...register('description')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="date" label={tm('datetime')} required error={errors.date?.message}>
              <Input type="datetime-local" {...register('date')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="location" label={tm('venue')} required error={errors.location?.message}>
              <Input {...register('location')} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title={tm('pricing')}>
        <FormGrid>
          <FormGridItem span={6}>
            <FormField id="price" label={tm('price')} required helper={tm('priceHelper')} error={errors.price?.message}>
              <Controller
                control={control}
                name="price"
                render={({ field }) => (
                  <InputCurrency value={field.value} onChange={(cents) => field.onChange(cents ?? 0)} onBlur={field.onBlur} />
                )}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="capacity" label={tm('capacity')} required error={errors.capacity?.message}>
              <Input type="number" {...register('capacity', { valueAsNumber: true })} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title={tm('media')}>
        <ProductImageField
          value={image}
          onChange={(url) => setValue('image', url, { shouldValidate: true })}
          error={errors.image?.message}
        />
        <ToggleField
          id="isActive"
          label={tm('active')}
          description={tm('activeHelper')}
          checked={isActive}
          onCheckedChange={(checked) => setValue('isActive', checked)}
          className="mt-4"
        />
      </FormSection>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          {event ? tm('save') : 'Criar evento'}
        </Button>
      </div>
    </form>
  )
}
