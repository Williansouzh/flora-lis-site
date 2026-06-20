'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, LoaderCircle } from 'lucide-react'
import {
  eventRegistrationSchema,
  type EventRegistrationValues,
} from '@/lib/validations/event'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/components/ui/field-error'

export function EventRegistrationForm({
  eventId,
  soldOut,
}: {
  eventId: string
  soldOut: boolean
}) {
  const [done, setDone] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EventRegistrationValues>({
    resolver: zodResolver(eventRegistrationSchema),
    defaultValues: { eventId },
  })

  async function onSubmit(values: EventRegistrationValues) {
    setServerError(null)
    try {
      const res = await fetch(`/api/events/${eventId}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      const data = await res.json()
      if (!res.ok) {
        setServerError(data.error ?? 'Não foi possível concluir a inscrição.')
        return
      }
      setDone(true)
    } catch {
      setServerError('Erro de conexão. Tente novamente.')
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-rosa-suave">
          <Check className="size-6 text-vinho" />
        </div>
        <p className="font-heading text-lg text-vinho">Inscrição confirmada!</p>
        <p className="text-sm text-texto-suave">
          Em breve entraremos em contato pelo WhatsApp com os detalhes.
        </p>
      </div>
    )
  }

  if (soldOut) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center">
        <p className="font-heading text-lg text-vinho">Vagas esgotadas</p>
        <p className="mt-1 text-sm text-texto-suave">
          Acompanhe nossas redes para novas turmas.
        </p>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6"
      noValidate
    >
      <h3 className="font-heading text-xl text-vinho">Garanta sua vaga</h3>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reg-name">Nome completo</Label>
        <Input id="reg-name" {...register('name')} aria-invalid={!!errors.name} />
        <FieldError message={errors.name?.message} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reg-phone">WhatsApp</Label>
        <Input
          id="reg-phone"
          placeholder="(11) 99999-9999"
          {...register('phone')}
          aria-invalid={!!errors.phone}
        />
        <FieldError message={errors.phone?.message} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reg-email">E-mail (opcional)</Label>
        <Input id="reg-email" type="email" {...register('email')} aria-invalid={!!errors.email} />
        <FieldError message={errors.email?.message} />
      </div>

      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting && <LoaderCircle className="size-4 animate-spin" />}
        Confirmar inscrição
      </Button>
    </form>
  )
}
