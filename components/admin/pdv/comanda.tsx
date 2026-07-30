'use client'

import { useState } from 'react'
import Image from 'next/image'
import {
  Banknote, Check, CreditCard, LoaderCircle, Minus,
  Plus, QrCode, ReceiptText, ShoppingBasket, Tag, Trash2, X,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { pdvTotals, usePdvStore, type CartItem } from '@/stores/pdv-store'
import type { PosPaymentMethod } from '@/types/order'

export function ComandaItem({ item }: { item: CartItem }) {
  const change = usePdvStore((s) => s.changeQuantity)
  const remove = usePdvStore((s) => s.removeItem)
  const [removing, setRemoving] = useState(false)
  const removeAnimated = () => {
    setRemoving(true)
    window.setTimeout(() => remove(item.key), 150)
  }
  return (
    <li className={`grid grid-cols-[40px_1fr_auto] gap-2.5 py-3 transition duration-150 ${removing ? 'translate-x-8 opacity-0' : ''}`}>
      <Image src={item.image} alt="" width={40} height={40} className="size-10 rounded-[var(--radius-sm)] object-cover" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-neutral-900">{item.name}{item.variantLabel ? ` · ${item.variantLabel}` : ''}</p>
        <p className="text-xs text-neutral-500">{formatCurrency(item.unitPrice)} cada</p>
        <div className="mt-2 flex items-center gap-1.5">
          <button type="button" onClick={() => change(item.key, -1)} aria-label={`Diminuir ${item.name}`} className="grid size-8 place-items-center rounded-full border border-neutral-200 hover:border-[var(--color-primary)]"><Minus className="size-3.5" /></button>
          <span key={item.quantity} className="w-6 animate-[pdv-bounce_.18s_ease-out] text-center text-sm font-bold tabular-nums">{item.quantity}</span>
          <button type="button" onClick={() => change(item.key, 1)} disabled={item.quantity >= item.maxStock} aria-label={`Aumentar ${item.name}`} className="grid size-8 place-items-center rounded-full border border-neutral-200 hover:border-[var(--color-primary)] disabled:opacity-40"><Plus className="size-3.5" /></button>
        </div>
      </div>
      <div className="flex flex-col items-end justify-between">
        <button type="button" onClick={removeAnimated} aria-label={`Remover ${item.name}`} className="grid size-8 place-items-center rounded-full text-red-600 hover:bg-red-50"><Trash2 className="size-4" /></button>
        <strong className="text-sm tabular-nums">{formatCurrency(item.unitPrice * item.quantity)}</strong>
      </div>
    </li>
  )
}

const METHODS: { value: PosPaymentMethod; label: string; icon: typeof Banknote }[] = [
  { value: 'dinheiro', label: 'Dinheiro', icon: Banknote },
  { value: 'pix', label: 'Pix', icon: QrCode },
  { value: 'cartao_debito', label: 'Débito', icon: CreditCard },
  { value: 'cartao_credito', label: 'Crédito', icon: CreditCard },
  { value: 'outro', label: 'Outro', icon: ReceiptText },
]

export function PaymentMethods({ disabled }: { disabled: boolean }) {
  const selected = usePdvStore((s) => s.paymentMethod)
  const select = usePdvStore((s) => s.setPaymentMethod)
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3 2xl:grid-cols-5">
      {METHODS.map(({ value, label, icon: Icon }) => (
        <button key={value} type="button" disabled={disabled} aria-pressed={selected === value} onClick={() => select(value)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] text-xs font-semibold transition active:scale-[.98] disabled:opacity-40 ${selected === value ? 'bg-[var(--color-primary)] text-white shadow-sm' : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'}`}>
          <Icon className="size-6" />{label}
        </button>
      ))}
    </div>
  )
}

export function CashChangeCalculator({ total }: { total: number }) {
  const received = usePdvStore((s) => s.cashReceived)
  const setReceived = usePdvStore((s) => s.setCashReceived)
  const change = Math.max(0, received - total)
  return (
    <div className="mt-3 rounded-xl bg-neutral-50 p-3">
      <label htmlFor="cash-received" className="mb-1 block text-xs font-semibold text-neutral-600">Valor recebido</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">R$</span>
        <input id="cash-received" type="number" min="0" step=".01" value={received ? received / 100 : ''} onChange={(event) => setReceived(Math.round(Number(event.target.value || 0) * 100))} className="h-12 w-full rounded-lg border border-neutral-200 bg-white pl-10 pr-3 text-right font-bold tabular-nums focus:border-[var(--color-primary)] focus:outline-none" placeholder="0,00" />
      </div>
      {received > 0 && <p className={`mt-2 flex justify-between text-sm font-bold ${received >= total ? 'text-emerald-700' : 'text-amber-700'}`}><span>{received >= total ? 'Troco' : 'Ainda falta'}</span><span>{formatCurrency(received >= total ? change : total - received)}</span></p>}
    </div>
  )
}

export function DiscountModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const kind = usePdvStore((s) => s.discountKind)
  const value = usePdvStore((s) => s.discountValue)
  const setDiscount = usePdvStore((s) => s.setDiscount)
  if (!open) return null
  const quick = kind === 'fixed' ? [1000, 2000, 5000] : [10, 20]
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/35 p-4" role="dialog" aria-modal="true" aria-labelledby="discount-title">
      <button className="absolute inset-0" onClick={onClose} aria-label="Fechar desconto" />
      <div className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between"><h2 id="discount-title" className="font-sans text-lg font-bold">Aplicar desconto</h2><button type="button" onClick={onClose} aria-label="Fechar" className="grid size-10 place-items-center rounded-full hover:bg-neutral-100"><X className="size-5" /></button></div>
        <div className="mt-4 grid grid-cols-2 rounded-lg bg-neutral-100 p-1">
          <button type="button" onClick={() => setDiscount('fixed', 0)} className={`h-10 rounded-md text-sm font-semibold ${kind === 'fixed' ? 'bg-white shadow-sm' : ''}`}>R$</button>
          <button type="button" onClick={() => setDiscount('percent', 0)} className={`h-10 rounded-md text-sm font-semibold ${kind === 'percent' ? 'bg-white shadow-sm' : ''}`}>%</button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">{quick.map((amount) => <button key={amount} type="button" onClick={() => setDiscount(kind, amount)} className="min-h-12 rounded-lg border border-neutral-200 font-semibold hover:border-[var(--color-primary)]">{kind === 'fixed' ? formatCurrency(amount) : `${amount}%`}</button>)}</div>
        <label className="mt-4 block text-xs font-semibold text-neutral-600" htmlFor="custom-discount">Valor personalizado</label>
        <div className="relative mt-1"><input id="custom-discount" autoFocus type="number" min="0" value={kind === 'fixed' ? value / 100 || '' : value || ''} onChange={(event) => setDiscount(kind, kind === 'fixed' ? Math.round(Number(event.target.value) * 100) : Number(event.target.value))} className="h-12 w-full rounded-lg border border-neutral-200 px-3 text-right font-bold focus:border-[var(--color-primary)] focus:outline-none" /><span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500">{kind === 'fixed' ? 'R$' : '%'}</span></div>
        <button type="button" onClick={onClose} className="mt-4 h-12 w-full rounded-lg bg-[var(--color-primary)] font-bold text-white">Aplicar desconto</button>
      </div>
    </div>
  )
}

export function ComandaPanel({ onFinalize, onDiscount, success }: { onFinalize: () => void; onDiscount: () => void; success: boolean }) {
  const state = usePdvStore()
  const { subtotal, discount, total } = pdvTotals(state)
  const itemCount = state.cart.reduce((sum, item) => sum + item.quantity, 0)
  const paid = state.paymentMethod === 'dinheiro' ? state.cashReceived >= total : Boolean(state.paymentMethod)
  const canFinish = total > 0 && paid && !state.isProcessing
  return (
    <aside id="comanda-panel" className="flex h-full min-h-[calc(100vh-5rem)] flex-col bg-white p-4 shadow-[-8px_0_24px_rgba(0,0,0,.06)] lg:border-l lg:border-neutral-200">
      <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
        <h2 className="font-sans text-lg font-bold">Comanda <span className="font-normal text-neutral-400">· {itemCount} {itemCount === 1 ? 'item' : 'itens'}</span></h2>
        <ShoppingBasket className="size-5 text-[var(--color-primary)]" />
      </div>
      <div className="min-h-40 flex-1 overflow-y-auto">
        {state.cart.length ? <ul className="divide-y divide-neutral-100">{state.cart.map((item) => <ComandaItem key={item.key} item={item} />)}</ul> : <div className="flex h-full min-h-64 flex-col items-center justify-center px-5 text-center"><div className="grid size-16 place-items-center rounded-full bg-neutral-100 text-neutral-400"><ShoppingBasket className="size-8" /></div><p className="mt-4 font-bold text-neutral-700">Nenhum item na comanda</p><p className="mt-1 max-w-64 text-sm leading-5 text-neutral-500">Busque um produto ou pressione 1–9 para adicionar</p></div>}
      </div>
      <div className="border-t border-neutral-200 pt-4">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-neutral-500"><span>Subtotal</span><span className="tabular-nums">{formatCurrency(subtotal)}</span></div>
          <div className="flex justify-between text-neutral-500"><span>Desconto</span><span className="tabular-nums">− {formatCurrency(discount)}</span></div>
          {discount > 0 && <p className="text-xs font-semibold text-emerald-700">Economia do cliente: {formatCurrency(discount)}</p>}
          <div className="flex items-center justify-between border-t border-neutral-100 pt-3"><span className="font-bold">Total</span><div className="flex items-center gap-2">{paid && total > 0 && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">Quitado</span>}<strong className="text-xl tabular-nums">{formatCurrency(total)}</strong></div></div>
        </div>
        <button type="button" onClick={onDiscount} disabled={!state.cart.length} className="my-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-neutral-200 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"><Tag className="size-4" /> Aplicar desconto <kbd className="ml-1 text-[10px] text-neutral-400">Ctrl+D</kbd></button>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">Pagamento</p>
        <PaymentMethods disabled={!state.cart.length} />
        {state.paymentMethod === 'dinheiro' && <CashChangeCalculator total={total} />}
        <button type="button" onClick={onFinalize} disabled={!canFinish} className="mt-4 flex min-h-16 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-3 py-4 text-lg font-bold text-white shadow-sm transition hover:brightness-110 hover:shadow-lg active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50">
          {success ? <><Check className="size-7 animate-[pdv-check_.35s_ease-out]" /> Venda finalizada!</> : state.isProcessing ? <><LoaderCircle className="size-5 animate-spin" /> Processando...</> : <>Finalizar venda · {formatCurrency(total)}</>}
        </button>
      </div>
    </aside>
  )
}
