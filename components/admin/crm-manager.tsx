'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { BellRing, Check, Plus, Users } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'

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
          <span className="eyebrow text-vinho">Relacionamento</span>
          <h1 className="mt-2 font-heading text-3xl text-bordo">CRM da floricultura</h1>
          <p className="mt-2 text-sm text-texto-suave">Histórico, valor do cliente e datas que geram recompra.</p>
        </div>
        <button onClick={() => { setContact(null); setOpen(true) }} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-vinho px-4 text-sm font-semibold text-white"><Plus className="size-4" /> Novo lembrete</button>
      </header>
      <section>
        <h2 className="flex items-center gap-2 font-semibold text-bordo"><BellRing className="size-5" /> Próximas datas</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {(data?.reminders ?? []).map((item) => (
            <article key={item.id} className="flex items-center gap-4 rounded-xl border border-border p-4">
              <time className="grid size-14 shrink-0 place-items-center rounded-lg bg-creme text-center text-xs font-bold text-vinho">{new Date(item.nextDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</time>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{item.customerName}</p><p className="text-xs text-texto-suave">{item.occasion} · {item.customerEmail}</p></div>
              <button onClick={() => void complete(item.id)} aria-label="Concluir lembrete" className="grid size-10 place-items-center rounded-full border border-border hover:bg-creme"><Check className="size-4" /></button>
            </article>
          ))}
          {data && !data.reminders.length && <p className="text-sm text-texto-suave">Nenhuma data cadastrada.</p>}
        </div>
      </section>
      <section>
        <h2 className="flex items-center gap-2 font-semibold text-bordo"><Users className="size-5" /> Clientes por valor</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[650px] text-sm"><thead className="bg-creme/70 text-left"><tr><th className="p-3">Cliente</th><th className="p-3">Pedidos</th><th className="p-3">Valor total</th><th className="p-3">Última compra</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-border">{(data?.contacts ?? []).map((item) => <tr key={item.email}><td className="p-3"><strong>{item.name}</strong><br/><span className="text-xs text-texto-suave">{item.email}</span></td><td className="p-3">{item.orders}</td><td className="p-3">{formatCurrency(item.lifetimeValue)}</td><td className="p-3">{new Date(item.lastOrderAt).toLocaleDateString('pt-BR')}</td><td className="p-3"><button onClick={() => { setContact(item); setOpen(true) }} className="text-xs font-semibold text-vinho">Criar lembrete</button></td></tr>)}</tbody></table>
        </div>
      </section>
      {open && <ReminderDialog contact={contact} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); void mutate() }} />}
    </div>
  )
}

function ReminderDialog({ contact, onClose, onSaved }: { contact: Contact | null; onClose: () => void; onSaved: () => void }) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    const response = await adminFetch('/api/admin/crm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...values, yearly: true }) })
    if (response.ok) onSaved()
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-xl bg-background p-6 shadow-xl"><h2 className="font-heading text-2xl text-bordo">Nova data importante</h2><input name="customerName" defaultValue={contact?.name} required placeholder="Nome do cliente" className="h-11 w-full rounded-lg border px-3" /><input name="customerEmail" type="email" defaultValue={contact?.email} required placeholder="E-mail" className="h-11 w-full rounded-lg border px-3" /><input name="customerPhone" defaultValue={contact?.phone} placeholder="Telefone" className="h-11 w-full rounded-lg border px-3" /><select name="occasion" className="h-11 w-full rounded-lg border px-3"><option value="aniversario">Aniversário</option><option value="casamento">Casamento</option><option value="namoro">Namoro</option><option value="maes">Dia das Mães</option><option value="outra">Outra data</option></select><input name="nextDate" type="date" required className="h-11 w-full rounded-lg border px-3" /><textarea name="notes" placeholder="Preferências e observações" className="min-h-20 w-full rounded-lg border p-3" /><div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="min-h-11 px-4">Cancelar</button><button className="min-h-11 rounded-lg bg-vinho px-5 font-semibold text-white">Salvar</button></div></form></div>
}
