'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { BellRing, Check, LoaderCircle, Plus, Users } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/select'
import { Modal } from '@/components/ui/modal'
import { FormField } from '@/components/ui/form-field'
import { crmReminderSchema, type CrmReminderFormValues } from '@/lib/validations/crm-reminder'

const OCCASION_LABELS: Record<CrmReminderFormValues['occasion'], string> = {
  aniversario: 'Aniversário',
  casamento: 'Casamento',
  namoro: 'Namoro',
  maes: 'Dia das Mães',
  outra: 'Outra data',
}

interface Contact {
  email: string
  name: string
  phone: string
  orders: number
  lifetimeValue: number
  lastOrderAt: string
}
interface Reminder {
  id: string
  customerEmail: string
  customerName: string
  occasion: string
  nextDate: string
  notes: string
}
interface Dashboard { contacts: Contact[]; reminders: Reminder[] }
const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

export function CrmManager() {
  const t = useTranslations('admin.crm')
  const { data, mutate } = useSWR<Dashboard>('/api/admin/crm', fetcher)
  const [open, setOpen] = useState(false)
  const [contact, setContact] = useState<Contact | null>(null)

  async function complete(id: string) {
    await adminFetch(`/api/admin/crm/reminders/${id}/complete`, { method: 'POST' })
    await mutate()
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow text-vinho">{t('eyebrow')}</span>
          <h1 className="mt-2 font-heading text-3xl text-bordo">{t('title')}</h1>
          <p className="mt-2 text-sm text-texto-suave">{t('description')}</p>
        </div>
        <button onClick={() => { setContact(null); setOpen(true) }} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-vinho px-4 text-sm font-semibold text-white"><Plus className="size-4" /> {t('reminder.new')}</button>
      </header>
      <section>
        <h2 className="flex items-center gap-2 font-semibold text-bordo"><BellRing className="size-5" /> {t('reminder.upcoming')}</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {(data?.reminders ?? []).map((item) => (
            <article key={item.id} className="flex items-center gap-4 rounded-xl border border-border p-4">
              <time className="grid size-14 shrink-0 place-items-center rounded-lg bg-creme text-center text-xs font-bold text-vinho">{new Date(item.nextDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</time>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{item.customerName}</p><p className="text-xs text-texto-suave">{item.occasion} · {item.customerEmail}</p></div>
              <button onClick={() => void complete(item.id)} aria-label={t('reminder.complete')} className="grid size-10 place-items-center rounded-full border border-border hover:bg-creme"><Check className="size-4" /></button>
            </article>
          ))}
          {data && !data.reminders.length && <p className="text-sm text-texto-suave">{t('reminder.empty')}</p>}
        </div>
      </section>
      <section>
        <h2 className="flex items-center gap-2 font-semibold text-bordo"><Users className="size-5" /> {t('topCustomers.title')}</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[650px] text-sm"><thead className="bg-creme/70 text-left"><tr><th className="p-3">{t('topCustomers.customer')}</th><th className="p-3">{t('topCustomers.orders')}</th><th className="p-3">{t('topCustomers.total')}</th><th className="p-3">{t('topCustomers.lastPurchase')}</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-border">{(data?.contacts ?? []).map((item) => <tr key={item.email}><td className="p-3"><strong>{item.name}</strong><br/><span className="text-xs text-texto-suave">{item.email}</span></td><td className="p-3">{item.orders}</td><td className="p-3">{formatCurrency(item.lifetimeValue)}</td><td className="p-3">{new Date(item.lastOrderAt).toLocaleDateString('pt-BR')}</td><td className="p-3"><button onClick={() => { setContact(item); setOpen(true) }} className="text-xs font-semibold text-vinho">{t('reminder.create')}</button></td></tr>)}</tbody></table>
        </div>
      </section>
      {open && <ReminderDialog contact={contact} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); void mutate() }} />}
    </div>
  )
}

function ReminderDialog({ contact, onClose, onSaved }: { contact: Contact | null; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations('admin.crm')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CrmReminderFormValues>({
    resolver: zodResolver(crmReminderSchema),
    defaultValues: {
      customerName: contact?.name ?? '',
      customerEmail: contact?.email ?? '',
      customerPhone: contact?.phone ?? '',
      occasion: 'aniversario',
      nextDate: '',
      notes: '',
    },
  })

  async function onSubmit(values: CrmReminderFormValues) {
    const response = await adminFetch('/api/admin/crm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...values, yearly: true }),
    })
    if (response.ok) onSaved()
  }

  return (
    <Modal open onClose={onClose} title={t('reminder.newDate')}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <FormField id="customerName" label={t('reminder.customerName')} required error={errors.customerName?.message}>
          <Input {...register('customerName')} />
        </FormField>
        <FormField id="customerEmail" label={t('reminder.email')} required error={errors.customerEmail?.message}>
          <Input type="email" {...register('customerEmail')} />
        </FormField>
        <FormField id="customerPhone" label={t('reminder.phone')} helper={t('reminder.phoneHelper')} error={errors.customerPhone?.message}>
          <Input {...register('customerPhone')} />
        </FormField>
        <FormField id="occasion" label={t('reminder.occasion')} required>
          <NativeSelect {...register('occasion')}>
            {Object.entries(OCCASION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="nextDate" label={t('reminder.date')} required error={errors.nextDate?.message}>
          <Input type="date" {...register('nextDate')} />
        </FormField>
        <FormField id="notes" label={t('reminder.notes')} helper={t('reminder.phoneHelper')} error={errors.notes?.message}>
          <Textarea rows={3} {...register('notes')} />
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>{t('reminder.cancel')}</Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <LoaderCircle className="size-4 animate-spin" />}
            Salvar
          </Button>
        </div>
      </form>
    </Modal>
  )
}
