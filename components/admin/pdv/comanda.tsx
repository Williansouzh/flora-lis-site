'use client'

import { useState } from 'react'
import Image from 'next/image'
import {
  Banknote, Check, CreditCard, GripVertical, LayoutGrid, List, LoaderCircle, Minus,
  Pencil, Plus, QrCode, ReceiptText, ShoppingBasket, Tag, Trash2, X,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { pdvTotals, usePdvStore, type CartItem } from '@/stores/pdv-store'
import type { PosPaymentMethod } from '@/types/order'
import {
  missingRequiredOrderFields,
  type OrderFieldConfig,
} from '@/types/order-fields'
import { DynamicOrderFields } from '@/components/order-fields/dynamic-order-fields'
import { UpsellStrip } from './upsell'
import { useTranslations } from 'next-intl'

export function ComandaItem({ item }: { item: CartItem }) {
  const t = useTranslations('admin.pdv')
  const change = usePdvStore((s) => s.changeQuantity)
  const remove = usePdvStore((s) => s.removeItem)
  const setItemNote = usePdvStore((s) => s.setItemNote)
  const reorderCart = usePdvStore((s) => s.reorderCart)
  const [removing, setRemoving] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const removeAnimated = () => {
    setRemoving(true)
    window.setTimeout(() => remove(item.key), 150)
  }
  return (
    <li
      draggable
      onDragStart={(event) => event.dataTransfer.setData('text/plain', item.key)}
      onDragOver={(event) => {
        event.preventDefault()
        if (!dragOver) setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragOver(false)
        const fromKey = event.dataTransfer.getData('text/plain')
        if (fromKey) reorderCart(fromKey, item.key)
      }}
      className={`rounded-lg py-3 transition duration-150 ${removing ? 'translate-x-8 opacity-0' : ''} ${dragOver ? 'bg-[color-mix(in_srgb,var(--color-primary)_6%,transparent)]' : ''}`}
    >
      <div className="grid grid-cols-[40px_1fr_auto] gap-2.5 lg:grid-cols-[16px_40px_1fr_auto]">
        <span className="mt-1.5 hidden cursor-grab text-neutral-300 active:cursor-grabbing lg:inline" aria-hidden="true"><GripVertical className="size-4" /></span>
        <Image src={item.image} alt="" width={40} height={40} className="size-10 rounded-[var(--radius-sm)] object-cover" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-neutral-900">{item.name}{item.variantLabel ? ` · ${item.variantLabel}` : ''}</p>
          <p className="text-xs text-neutral-500">{formatCurrency(item.unitPrice)} cada</p>
          <div className="mt-2 flex items-center gap-1.5">
            <button type="button" onClick={() => change(item.key, -1)} aria-label={`Diminuir ${item.name}`} className="grid size-9 place-items-center rounded-full border border-neutral-200 hover:border-[var(--color-primary)] sm:size-8"><Minus className="size-3.5" /></button>
            <span key={item.quantity} className="w-6 animate-[pdv-bounce_.18s_ease-out] text-center text-sm font-bold tabular-nums">{item.quantity}</span>
            <button type="button" onClick={() => change(item.key, 1)} disabled={item.quantity >= item.maxStock} aria-label={`Aumentar ${item.name}`} className="grid size-9 place-items-center rounded-full border border-neutral-200 hover:border-[var(--color-primary)] disabled:opacity-40 sm:size-8"><Plus className="size-3.5" /></button>
            <button type="button" onClick={() => setNoteOpen((open) => !open)} aria-label={`Observação para ${item.name}`} aria-pressed={noteOpen} className={`grid size-9 place-items-center rounded-full border transition sm:size-8 ${noteOpen || item.note ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-neutral-200 text-neutral-400 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'}`}><Pencil className="size-3.5" /></button>
          </div>
        </div>
        <div className="flex flex-col items-end justify-between">
          <button type="button" onClick={removeAnimated} aria-label={`Remover ${item.name}`} className="grid size-9 place-items-center rounded-full text-red-600 hover:bg-red-50 sm:size-8"><Trash2 className="size-4" /></button>
          <strong className="text-sm tabular-nums">{formatCurrency(item.unitPrice * item.quantity)}</strong>
        </div>
      </div>
      {noteOpen ? (
        <input
          autoFocus
          value={item.note}
          onChange={(event) => setItemNote(item.key, event.target.value)}
          onBlur={() => setNoteOpen(false)}
          onKeyDown={(event) => event.key === 'Enter' && setNoteOpen(false)}
          placeholder={t('order.notePlaceholder')}
          aria-label={`Observação de ${item.name}`}
          className="mt-2 h-10 w-full rounded-md border border-neutral-200 px-3 text-base outline-none focus:border-[var(--color-primary)] lg:ml-[58px] lg:h-9 lg:w-[calc(100%-58px)] lg:text-xs"
        />
      ) : item.note ? (
        <p className="mt-1.5 truncate text-xs italic text-neutral-500 lg:ml-[58px] lg:max-w-[calc(100%-58px)]">&ldquo;{item.note}&rdquo;</p>
      ) : null}
    </li>
  )
}

export function ComandaBasketView({ items }: { items: CartItem[] }) {
  const t = useTranslations('admin.pdv')
  const change = usePdvStore((s) => s.changeQuantity)
  const remove = usePdvStore((s) => s.removeItem)
  return (
    <ul className="space-y-3">
      {items.map((item, index) => (
        <li key={item.key} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-neutral-100 bg-[#FAFAF8] p-2.5 shadow-sm">
          <span className="grid size-6 shrink-0 place-items-center rounded-full border border-neutral-200 bg-white text-[10px] font-semibold text-neutral-500">{index + 1}</span>
          <div className="relative size-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-neutral-100">
            <Image src={item.image} alt="" fill sizes="64px" className="object-cover" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-neutral-900">{item.name}{item.variantLabel ? ` · ${item.variantLabel}` : ''}</p>
            <p className="text-xs tabular-nums text-neutral-500">{item.quantity} × {formatCurrency(item.unitPrice)}</p>
            {item.note && <p className="mt-0.5 truncate text-xs italic text-neutral-500">&ldquo;{item.note}&rdquo;</p>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <strong className="text-sm tabular-nums">{formatCurrency(item.unitPrice * item.quantity)}</strong>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => change(item.key, -1)} aria-label={`Diminuir ${item.name}`} className="grid size-9 place-items-center rounded-full border border-neutral-200 hover:border-[var(--color-primary)] sm:size-7"><Minus className="size-3.5" /></button>
              <button type="button" onClick={() => change(item.key, 1)} disabled={item.quantity >= item.maxStock} aria-label={`Aumentar ${item.name}`} className="grid size-9 place-items-center rounded-full border border-neutral-200 hover:border-[var(--color-primary)] disabled:opacity-40 sm:size-7"><Plus className="size-3.5" /></button>
              <button type="button" onClick={() => remove(item.key)} aria-label={`Remover ${item.name}`} className="grid size-9 place-items-center rounded-full text-red-600 hover:bg-red-50 sm:size-7"><Trash2 className="size-3.5" /></button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function ComandaViewToggle() {
  const t = useTranslations('admin.pdv')
  const view = usePdvStore((s) => s.comandaView)
  const setView = usePdvStore((s) => s.setComandaView)
  return (
    <div className="flex rounded-full border border-neutral-200 p-0.5" role="group" aria-label={t('order.viewMode')}>
      <button type="button" onClick={() => setView('list')} aria-pressed={view === 'list'} aria-label={t('order.viewList')} title={t('order.viewListShort')} className={`grid size-9 place-items-center rounded-full transition sm:size-7 ${view === 'list' ? 'bg-[var(--color-primary)] text-white' : 'text-neutral-400 hover:text-neutral-600'}`}><List className="size-3.5" /></button>
      <button type="button" onClick={() => setView('basket')} aria-pressed={view === 'basket'} aria-label={t('order.viewBasket')} title={t('order.viewBasketShort')} className={`grid size-9 place-items-center rounded-full transition sm:size-7 ${view === 'basket' ? 'bg-[var(--color-primary)] text-white' : 'text-neutral-400 hover:text-neutral-600'}`}><LayoutGrid className="size-3.5" /></button>
    </div>
  )
}

/*
 * Só valor e ícone. Os rótulos são os MESMOS do recibo e do export de pedidos
 * (`orders.payment.*`) — manter uma segunda lista aqui era duplicação pronta
 * para divergir no primeiro rename.
 */
const METHODS: { value: PosPaymentMethod; icon: typeof Banknote }[] = [
  { value: 'dinheiro', icon: Banknote },
  { value: 'pix', icon: QrCode },
  { value: 'cartao_debito', icon: CreditCard },
  { value: 'cartao_credito', icon: CreditCard },
  { value: 'outro', icon: ReceiptText },
]

export function PaymentMethods({ disabled }: { disabled: boolean }) {
  const to = useTranslations('orders')
  const selected = usePdvStore((s) => s.paymentMethod)
  const select = usePdvStore((s) => s.setPaymentMethod)
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3 2xl:grid-cols-5">
      {METHODS.map(({ value, icon: Icon }) => (
        <button key={value} type="button" disabled={disabled} aria-pressed={selected === value} onClick={() => select(value)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] text-xs font-semibold transition active:scale-[.98] disabled:opacity-40 ${selected === value ? 'bg-[var(--color-primary)] text-white shadow-sm' : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'}`}>
          <Icon className="size-6" />
          {to(`payment.${value}`)}
        </button>
      ))}
    </div>
  )
}

export function CashChangeCalculator({ total }: { total: number }) {
  const t = useTranslations('admin.pdv')
  const received = usePdvStore((s) => s.cashReceived)
  const setReceived = usePdvStore((s) => s.setCashReceived)
  const change = Math.max(0, received - total)
  return (
    <div className="mt-3 rounded-xl bg-neutral-50 p-3">
      <label htmlFor="cash-received" className="mb-1 block text-xs font-semibold text-neutral-600">{t('order.amountReceived')}</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">R$</span>
        <input id="cash-received" type="number" inputMode="decimal" min="0" step=".01" value={received ? received / 100 : ''} onChange={(event) => setReceived(Math.round(Number(event.target.value || 0) * 100))} className="h-12 w-full rounded-lg border border-neutral-200 bg-white pl-10 pr-3 text-right text-base font-bold tabular-nums focus:border-[var(--color-primary)] focus:outline-none" placeholder="0,00" />
      </div>
      {received > 0 && <p className={`mt-2 flex justify-between text-sm font-bold ${received >= total ? 'text-emerald-700' : 'text-amber-700'}`}><span>{received >= total ? 'Troco' : 'Ainda falta'}</span><span>{formatCurrency(received >= total ? change : total - received)}</span></p>}
    </div>
  )
}

export function DiscountModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('admin.pdv')
  const kind = usePdvStore((s) => s.discountKind)
  const value = usePdvStore((s) => s.discountValue)
  const setDiscount = usePdvStore((s) => s.setDiscount)
  if (!open) return null
  const quick = kind === 'fixed' ? [1000, 2000, 5000] : [10, 20]
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/35 p-4" role="dialog" aria-modal="true" aria-labelledby="discount-title">
      <button className="absolute inset-0" onClick={onClose} aria-label={t('order.closeDiscount')} />
      <div className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between"><h2 id="discount-title" className="font-sans text-lg font-bold">{t('order.applyDiscount')}</h2><button type="button" onClick={onClose} aria-label={t('order.close')} className="grid size-10 place-items-center rounded-full hover:bg-neutral-100"><X className="size-5" /></button></div>
        <div className="mt-4 grid grid-cols-2 rounded-lg bg-neutral-100 p-1">
          <button type="button" onClick={() => setDiscount('fixed', 0)} className={`h-10 rounded-md text-sm font-semibold ${kind === 'fixed' ? 'bg-white shadow-sm' : ''}`}>R$</button>
          <button type="button" onClick={() => setDiscount('percent', 0)} className={`h-10 rounded-md text-sm font-semibold ${kind === 'percent' ? 'bg-white shadow-sm' : ''}`}>%</button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">{quick.map((amount) => <button key={amount} type="button" onClick={() => setDiscount(kind, amount)} className="min-h-12 rounded-lg border border-neutral-200 font-semibold hover:border-[var(--color-primary)]">{kind === 'fixed' ? formatCurrency(amount) : `${amount}%`}</button>)}</div>
        <label className="mt-4 block text-xs font-semibold text-neutral-600" htmlFor="custom-discount">{t('order.customValue')}</label>
        <div className="relative mt-1"><input id="custom-discount" type="number" inputMode="decimal" min="0" value={kind === 'fixed' ? value / 100 || '' : value || ''} onChange={(event) => setDiscount(kind, kind === 'fixed' ? Math.round(Number(event.target.value) * 100) : Number(event.target.value))} className="h-12 w-full rounded-lg border border-neutral-200 px-3 text-right text-base font-bold focus:border-[var(--color-primary)] focus:outline-none" /><span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500">{kind === 'fixed' ? 'R$' : '%'}</span></div>
        <button type="button" onClick={onClose} className="mt-4 h-12 w-full rounded-lg bg-[var(--color-primary)] font-bold text-white">{t('terminal.shortcutList.applyDiscount')}</button>
      </div>
    </div>
  )
}

export function ComandaPanel({ onFinalize, onDiscount, success, orderFields }: { onFinalize: () => void; onDiscount: () => void; success: boolean; orderFields?: OrderFieldConfig[] }) {
  const t = useTranslations('admin.pdv')
  const state = usePdvStore()
  const { subtotal, discount, total } = pdvTotals(state)
  const itemCount = state.cart.reduce((sum, item) => sum + item.quantity, 0)
  const paid = state.paymentMethod === 'dinheiro' ? state.cashReceived >= total : Boolean(state.paymentMethod)
  // Campo obrigatório em branco trava a venda no PDV pelo mesmo motivo que
  // trava no checkout: se a loja exige o horário do velório, entregar sem ele
  // é o erro que o campo existe para evitar.
  const missing = missingRequiredOrderFields(orderFields, state.extraFields)
  const canFinish = total > 0 && paid && !state.isProcessing && missing.length === 0
  return (
    <aside id="comanda-panel" className="flex h-full flex-col bg-white p-4 shadow-[-8px_0_24px_rgba(0,0,0,.06)] lg:min-h-[calc(100dvh-5rem)] lg:border-l lg:border-neutral-200">
      <div className="flex items-center justify-between border-b border-neutral-100 pb-3 pr-12 lg:pr-0">
        <h2 className="font-sans text-lg font-bold">
          {t('order.title')}{' '}
          <span className="font-normal text-neutral-400">
            · {t('order.itemCount', { count: itemCount })}
          </span>
        </h2>
        {state.cart.length ? <ComandaViewToggle /> : <ShoppingBasket className="size-5 text-[var(--color-primary)]" />}
      </div>
      <div className="min-h-40 flex-1 overflow-y-auto">
        {state.cart.length ? (
          state.comandaView === 'basket'
            ? <div className="py-3"><ComandaBasketView items={state.cart} /></div>
            : <ul className="divide-y divide-neutral-100">{state.cart.map((item) => <ComandaItem key={item.key} item={item} />)}</ul>
        ) : (
          <div className="flex h-full min-h-64 flex-col items-center justify-center px-5 text-center"><div className="grid size-16 place-items-center rounded-full bg-neutral-100 text-neutral-400"><ShoppingBasket className="size-8" /></div><p className="mt-4 font-bold text-neutral-700">{t('order.empty')}</p><p className="mt-1 max-w-64 text-sm leading-5 text-neutral-500">{t('order.emptyHint')}</p></div>
        )}
      </div>
      <div className="border-t border-neutral-200 pt-4">
        {/* Campos extras da loja — a MESMA definição usada no checkout. */}
        {state.cart.length > 0 && (
          <div className="mb-4 space-y-4 empty:mb-0">
            <DynamicOrderFields
              idPrefix="pdv"
              configs={orderFields}
              values={state.extraFields}
              onChange={state.setExtraField}
            />
            {missing.length > 0 && (
              <p className="text-xs font-semibold text-amber-700">
                {t('order.missingFields', {
                  fields: missing.map((field) => field.label).join(', '),
                })}
              </p>
            )}
          </div>
        )}
        <UpsellStrip />
        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-neutral-500"><span>{t('order.subtotal')}</span><span className="tabular-nums">{formatCurrency(subtotal)}</span></div>
          <div className="flex justify-between text-neutral-500"><span>{t('order.discount')}</span><span className="tabular-nums">− {formatCurrency(discount)}</span></div>
          {discount > 0 && <p className="text-xs font-semibold text-emerald-700">Economia do cliente: {formatCurrency(discount)}</p>}
          <div className="flex items-center justify-between border-t border-neutral-100 pt-3"><span className="font-bold">{t('order.total')}</span><div className="flex items-center gap-2">{paid && total > 0 && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">{t('order.settled')}</span>}<strong className="text-xl tabular-nums">{formatCurrency(total)}</strong></div></div>
        </div>
        <button type="button" onClick={onDiscount} disabled={!state.cart.length} className="my-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-neutral-200 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"><Tag className="size-4" />{t('terminal.shortcutList.applyDiscount')}<kbd className="ml-1 text-[10px] text-neutral-400">Ctrl+D</kbd></button>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">{t('order.payment')}</p>
        <PaymentMethods disabled={!state.cart.length} />
        {state.paymentMethod === 'dinheiro' && <CashChangeCalculator total={total} />}
        <button type="button" onClick={onFinalize} disabled={!canFinish} className="mt-4 flex min-h-16 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-3 py-4 text-lg font-bold text-white shadow-sm transition hover:brightness-110 hover:shadow-lg active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50">
          {success ? <><Check className="size-7 animate-[pdv-check_.35s_ease-out]" /> {t('order.completed')}</> : state.isProcessing ? <><LoaderCircle className="size-5 animate-spin" /> {t('order.processing')}</> : <>{t('order.finalize', { total: formatCurrency(total) })}</>}
        </button>
      </div>
    </aside>
  )
}
