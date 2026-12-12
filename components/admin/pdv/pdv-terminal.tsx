'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import useSWR from 'swr'
import { Check, CircleHelp, LockKeyhole, Maximize2, Minimize2, ShoppingBasket, Wallet, X } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'
import { pdvTotals, usePdvStore } from '@/stores/pdv-store'
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts'
import type { CashSession } from '@/lib/repositories/cash-session.repository.api'
import type { Product } from '@/types/product'
import { freezeOrderFields, type OrderFieldConfig } from '@/types/order-fields'
import { CategoryPills, ProductGrid, SearchBar } from './catalog'
import { ComandaPanel, DiscountModal } from './comanda'
import { useTranslations } from 'next-intl'

const fetcher = (url: string) => adminFetch(url).then((response) => response.json())

export function CashierStatus({ cashSession }: { cashSession: CashSession | null }) {
  const t = useTranslations('admin.pdv')
  if (!cashSession) return <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800"><span className="size-2 rounded-full bg-amber-500" /> {t('terminal.registerClosed')}</span>
  const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(cashSession.openedAt))
  return <Link href="/admin/caixa" className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"><span className="size-2 rounded-full bg-emerald-500" /> Caixa aberto · {formatCurrency(cashSession.openingFloat)} · Desde {time}</Link>
}

function KeyboardShortcuts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('admin.pdv')
  if (!open) return null
  /* Tecla → chave do rótulo; o texto é resolvido no render. */
  const shortcuts = [
    ['/', 'focusSearch'],
    ['1–9', 'addProduct'],
    ['+ / −', 'editLastItem'],
    ['Ctrl+D', 'applyDiscount'],
    ['Enter', 'finalize'],
    ['Esc', 'clearOrClose'],
  ] as const
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/35 p-4" role="dialog" aria-modal="true"><button className="absolute inset-0" onClick={onClose} aria-label={t('terminal.closeShortcuts')} /><div className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 className="font-sans text-lg font-bold">{t('terminal.shortcuts')}</h2><button onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-neutral-100" aria-label={t('terminal.close')}><X className="size-5" /></button></div><dl className="mt-4 space-y-2">{shortcuts.map(([key, labelKey]) => <div key={key} className="flex items-center justify-between"><dt className="text-sm text-neutral-600">{t(`terminal.shortcutList.${labelKey}`)}</dt><dd><kbd className="rounded border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs font-bold">{key}</kbd></dd></div>)}</dl></div></div>
}

interface ProductPage {
  products: Product[]
  total: number
  page: number
  pages: number
}

export function PdvTerminal({ cashSession, fiscalAvailable = false, fiscalDefault = false, logoUrl = '', storeName = 'Flora & Lis', orderFields }: { cashSession: CashSession | null; fiscalAvailable?: boolean; fiscalDefault?: boolean; logoUrl?: string; storeName?: string; orderFields?: OrderFieldConfig[] }) {
  const t = useTranslations('admin.pdv')
  const terminalRef = useRef<HTMLDivElement>(null)
  const searchQuery = usePdvStore((state) => state.searchQuery)
  const selectedCategory = usePdvStore((state) => state.selectedCategory)
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery)
  const [page, setPage] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const productUrl = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: '18', onlyActive: 'true' })
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim().replace(/^#/, ''))
    if (selectedCategory !== 'todos') params.set('category', selectedCategory)
    return `/api/products?${params}`
  }, [debouncedSearch, page, selectedCategory])
  const { data, isLoading } = useSWR<ProductPage>(productUrl, fetcher, { keepPreviousData: true })
  const products = useMemo(() => data?.products ?? [], [data])
  const searchRef = useRef<HTMLInputElement>(null)
  const [discountOpen, setDiscountOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [comandaOpen, setComandaOpen] = useState(false)
  const [success, setSuccess] = useState(false)
  const [toast, setToast] = useState<{ text: string; receiptUrl?: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fiscalSale, setFiscalSale] = useState(fiscalDefault)
  const [buyerCnpj, setBuyerCnpj] = useState('')
  const store = usePdvStore()
  const { discount, total } = pdvTotals(store)
  const itemCount = store.cart.reduce((sum, item) => sum + item.quantity, 0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery)
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === terminalRef.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await terminalRef.current?.requestFullscreen()
  }

  const finalize = useCallback(async () => {
    if (!store.cart.length || !store.paymentMethod || store.isProcessing) return
    if (store.paymentMethod === 'dinheiro' && store.cashReceived < total) return
    // Mesmo congelamento de rótulo do checkout: a venda de hoje precisa
    // continuar legível se a loja desligar o campo amanhã.
    const extraFields = freezeOrderFields(orderFields, store.extraFields)
    store.setProcessing(true)
    setError(null)
    try {
      const response = await adminFetch('/api/orders/pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: store.cart.map((item) => ({ productId: item.productId, variantLabel: item.variantLabel, quantity: item.quantity })),
          payments: [{ method: store.paymentMethod, amount: total }],
          discount,
          fiscal: fiscalAvailable && fiscalSale,
          ...(buyerCnpj ? { buyerCnpj: buyerCnpj.replace(/\D/g, '') } : {}),
          ...(extraFields.length ? { extraFields } : {}),
        }),
      })
      const body = await response.json().catch(() => null) as { order?: { id: string }; error?: string } | null
      if (!response.ok || !body?.order) throw new Error(body?.error ?? t('terminal.saleFailed'))
      setSuccess(true)
      const receiptUrl = `/admin/pedidos/${body.order.id}/recibo`
      setToast({ text: `Venda finalizada! #${body.order.id.slice(-4).toUpperCase()}`, receiptUrl })
      window.setTimeout(() => {
        store.resetSale()
        setSuccess(false)
        setComandaOpen(false)
        window.open(receiptUrl, '_blank', 'noopener')
      }, 650)
      window.setTimeout(() => setToast(null), 6000)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Erro inesperado.')
      store.setProcessing(false)
    }
  }, [buyerCnpj, discount, fiscalAvailable, fiscalSale, orderFields, store, t, total])

  const shortcutOptions = useMemo(() => ({
    productsCount: products.length,
    onProduct: (index: number) => {
      const product = products[index]
      const variant = product?.variants?.find((item) => item.isActive !== false)
      if (product) store.addProduct(product, variant?.label ?? null, variant?.price)
    },
    onSearch: () => searchRef.current?.focus(),
    onEscape: () => {
      if (discountOpen) setDiscountOpen(false)
      else if (helpOpen) setHelpOpen(false)
      else if (comandaOpen) setComandaOpen(false)
      else store.setSearchQuery('')
    },
    onDiscount: () => store.cart.length && setDiscountOpen(true),
    onLastQuantity: (delta: number) => {
      const last = store.cart.at(-1)
      if (last) store.changeQuantity(last.key, delta)
    },
    onEnter: finalize,
    onHelp: () => setHelpOpen(true),
  }), [products, store, discountOpen, helpOpen, comandaOpen, finalize])
  useKeyboardShortcuts(shortcutOptions)

  return (
    <div ref={terminalRef} className="relative -mx-4 -my-5 min-h-[calc(100dvh-4rem)] bg-[#FAFAF8] fullscreen:m-0 fullscreen:h-dvh fullscreen:overflow-auto md:-mx-8 md:-my-7 lg:overflow-auto">
      <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="min-w-0 p-4 pb-28 md:p-6 md:pb-28 lg:pb-8 xl:p-8">
          <header className="mb-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              {logoUrl && <span className="relative block size-12 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-white"><Image src={logoUrl} alt={`Logo ${storeName}`} fill sizes="48px" className="object-contain p-1" /></span>}
              <div className="min-w-0"><h1 className="truncate font-heading text-2xl text-[var(--color-primary)] md:text-3xl">{storeName} · PDV</h1><p className="mt-1 text-sm text-neutral-500">{t('subtitle')}</p></div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
              <CashierStatus cashSession={cashSession} />
              <button type="button" onClick={toggleFullscreen} className="hidden size-10 place-items-center rounded-full border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 lg:grid" aria-label={fullscreen ? 'Sair da tela cheia' : 'Abrir PDV em tela cheia'} title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}>{fullscreen ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}</button>
              <button type="button" onClick={() => setHelpOpen(true)} className="hidden size-10 place-items-center rounded-full border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 lg:grid" aria-label={t('terminal.showShortcuts')}><CircleHelp className="size-5" /></button>
            </div>
          </header>
          {fiscalAvailable && <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-neutral-200 bg-white p-3 text-sm"><label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={fiscalSale} onChange={(e) => setFiscalSale(e.target.checked)} className="size-5" />{t('terminal.issueInvoice')}</label>{fiscalSale && <label className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-neutral-600 sm:flex-initial">{t('terminal.buyerTaxId')}<input inputMode="numeric" value={buyerCnpj} onChange={(e) => setBuyerCnpj(e.target.value.replace(/\D/g, '').slice(0, 14))} placeholder={t('terminal.buyerTaxIdHelper')} className="h-10 min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 text-base sm:text-sm" /></label>}</div>}
          <div className="sticky top-16 z-20 -mx-2 space-y-3 bg-[#FAFAF8]/95 px-2 pb-4 pt-1 backdrop-blur lg:top-0">
            <SearchBar inputRef={searchRef} />
            <CategoryPills onChange={() => setPage(1)} />
          </div>
          <ProductGrid products={products} page={data?.page ?? page} pages={data?.pages ?? 1} total={data?.total ?? 0} loading={isLoading} onPageChange={setPage} />
        </section>
        {/* Desktop: Comanda fixa na coluna direita */}
        <div className="hidden border-t border-neutral-200 lg:sticky lg:top-0 lg:block lg:h-dvh lg:border-t-0">
          <ComandaPanel onFinalize={finalize} onDiscount={() => setDiscountOpen(true)} success={success} orderFields={orderFields} />
        </div>
      </div>

      {/* Mobile/Tablet (< lg): barra fixa inferior para abrir a Comanda */}
      {cashSession && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,.08)] backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setComandaOpen(true)}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg bg-[var(--color-primary)] px-4 text-sm font-bold text-white shadow-sm active:scale-[.99]"
          >
            <span className="flex items-center gap-2">
              <ShoppingBasket className="size-5" />
              <span>{t('order.title')} · {t('order.itemCount', { count: itemCount })}</span>
            </span>
            <span className="text-base tabular-nums">{formatCurrency(total)}</span>
          </button>
        </div>
      )}

      {/* Mobile/Tablet (< lg): Bottom Sheet da Comanda */}
      {comandaOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-neutral-950/50 backdrop-blur-sm lg:hidden" role="dialog" aria-modal="true" aria-label={t('order.title')}>
          <button type="button" className="flex-1" onClick={() => setComandaOpen(false)} aria-label={t('terminal.close')} />
          <div className="relative flex max-h-[90dvh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setComandaOpen(false)}
              aria-label={t('terminal.close')}
              className="absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
            >
              <X className="size-5" />
            </button>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              <ComandaPanel onFinalize={finalize} onDiscount={() => setDiscountOpen(true)} success={success} orderFields={orderFields} />
            </div>
          </div>
        </div>
      )}

      {!cashSession && <div className="fixed inset-0 z-[60] grid place-items-center bg-neutral-950/55 p-4 backdrop-blur-sm"><div className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-2xl"><div className="mx-auto grid size-16 place-items-center rounded-full bg-amber-50 text-amber-700"><LockKeyhole className="size-8" /></div><h2 className="mt-5 font-sans text-2xl font-bold">{t('terminal.registerClosed')}</h2><p className="mt-2 text-sm leading-6 text-neutral-600">{t('terminal.registerClosedHint')}</p><Link href="/admin/caixa" className="mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] font-bold text-white hover:brightness-110"><Wallet className="size-5" /> {t('terminal.openRegister')}</Link></div></div>}
      <DiscountModal open={discountOpen} onClose={() => setDiscountOpen(false)} />
      <KeyboardShortcuts open={helpOpen} onClose={() => setHelpOpen(false)} />
      {error && <div role="alert" className="fixed bottom-20 left-1/2 z-[90] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl bg-red-700 px-4 py-3 text-center text-sm font-semibold text-white shadow-xl lg:bottom-5">{error}</div>}
      {toast && <div role="status" className="fixed bottom-20 left-1/2 z-[90] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-xl lg:bottom-5"><span className="flex items-center gap-2"><Check className="size-5 shrink-0" />{toast.text}</span>{toast.receiptUrl && <a href={toast.receiptUrl} target="_blank" rel="noopener noreferrer" className="rounded-md bg-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/30">Recibo</a>}</div>}
    </div>
  )
}
