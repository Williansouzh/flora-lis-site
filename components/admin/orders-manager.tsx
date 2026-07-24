'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ImageOff,
  LayoutGrid,
  List as ListIcon,
  MessageCircle,
  Search,
  SearchX,
  ShoppingBag,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { NativeSelect } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { SmartImage } from '@/components/ui/smart-image'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { formatCurrency, formatDateTime, plural } from '@/lib/utils/format'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { PaginatedOrders } from '@/lib/repositories/order.repository.api'
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
} from '@/types/order'
import { EmptyState } from '@/components/admin/empty-state'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

const PAGE_SIZE = 20

/*
 * Cor por status, e não por estética. O lojista escaneia esta lista dezenas de
 * vezes por dia: o que exige AÇÃO dele (pendente, em preparo) puxa atenção; o
 * que já terminou (entregue) recua; cancelado usa o tom de erro.
 */
const STATUS_VARIANT: Record<
  OrderStatus,
  'rosa' | 'dourado' | 'vinho' | 'neutral' | 'esgotado' | 'sucesso' | 'alerta' | 'perigo'
> = {
  pendente: 'alerta',
  confirmado: 'rosa',
  em_preparo: 'vinho',
  em_entrega: 'dourado',
  entregue: 'sucesso',
  cancelado: 'perigo',
}

/**
 * Próximo passo natural de cada status. É o que vira o botão PRIMÁRIO do card.
 *
 * Antes havia um <select> de status solto ao lado de cada pedido: um clique
 * torto mudava o estado de um pedido real, sem confirmação e sem desfazer.
 * Agora o caminho comum é um botão explícito ("Marcar em preparo"), e mudar
 * para qualquer outro estado exige abrir o pedido.
 */
const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  pendente: 'confirmado',
  confirmado: 'em_preparo',
  em_preparo: 'em_entrega',
  em_entrega: 'entregue',
}

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  pendente: 'Confirmar',
  confirmado: 'Marcar em preparo',
  em_preparo: 'Saiu para entrega',
  em_entrega: 'Marcar entregue',
}

function allowedManualStatuses(current: OrderStatus): OrderStatus[] {
  if (current === 'cancelado' || current === 'entregue') return [current]
  const currentIndex = ORDER_STATUSES.indexOf(current)
  return ORDER_STATUSES.filter(
    (status, index) =>
      status === 'cancelado' ||
      status === current ||
      (status !== 'pendente' && index > currentIndex),
  )
}

function cancelConfirmation(order: Order): string {
  if (
    order.paymentStatus === 'approved' &&
    order.refundStatus !== 'refunded'
  ) {
    return `Cancelar o pedido de ${order.customerName}? O reembolso integral será solicitado ao Mercado Pago. O estoque só voltará depois da confirmação do gateway.`
  }
  return `Cancelar o pedido de ${order.customerName}? O estoque dos itens volta para o catálogo.`
}

/**
 * Data de entrega em dd/mm.
 *
 * `deliveryDate` chega como ISO completo do banco, mas o DTO aceita também
 * "AAAA-MM-DD" do checkout — concatenar hora numa string que já tem hora
 * produzia Invalid Date. Aqui a string é normalizada antes do parse, e um
 * valor irreconhecível vira "sem data" em vez de quebrar o card.
 */
function formatDeliveryDate(raw?: string | null): string {
  if (!raw) return 'sem data'
  // Data pura (sem hora) é lida ao meio-dia para não escorregar de fuso.
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'sem data'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Só dígitos, para o link do WhatsApp. */
const waLink = (phone: string) =>
  `https://wa.me/${phone.replace(/\D/g, '').replace(/^(?!55)/, '55')}`

/** Modo de exibição da lista de pedidos, lembrado entre visitas. */
type ViewMode = 'card' | 'lista'
const VIEW_KEY = 'flora:orders-view'

export function OrdersManager({ initial }: { initial: PaginatedOrders }) {
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'todos'>('todos')
  const [statusError, setStatusError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [minReais, setMinReais] = useState('')
  const [maxReais, setMaxReais] = useState('')
  const [priceRange, setPriceRange] = useState<{ min?: number; max?: number }>({})
  const [expanded, setExpanded] = useState<string | null>(null)

  /*
   * Modo card/lista. Preferência do lojista, então persiste em localStorage.
   * Nasce em 'card' no servidor e no primeiro render para casar a hidratação;
   * o valor salvo é lido logo depois, num efeito.
   */
  const [view, setView] = useState<ViewMode>('card')
  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY)
    if (saved === 'lista' || saved === 'card') setView(saved)
  }, [])
  const changeView = (mode: ViewMode) => {
    setView(mode)
    localStorage.setItem(VIEW_KEY, mode)
  }

  /*
   * Fotos dos itens. O pedido guarda um SNAPSHOT (nome e preço na hora da
   * compra) mas não a imagem, então ela vem do catálogo. Produto excluído
   * depois da venda simplesmente não tem foto — o nome no snapshot continua
   * correto, que é o que importa para separar o pedido.
   */
  const { data: catalog } = useSWR<{ products: { id: string; images: string[] }[] }>(
    '/api/products',
    fetcher,
  )
  const productImages = Object.fromEntries(
    (catalog?.products ?? []).map((p) => [p.id, p.images[0]]),
  ) as Record<string, string | undefined>

  // Debounce da busca — volta para a página 1 a cada novo termo.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  // Debounce da faixa de preço (reais no campo → centavos na query).
  useEffect(() => {
    const t = setTimeout(() => {
      const toCents = (v: string) => {
        const n = Number(v)
        return v.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined
      }
      setPriceRange({ min: toCents(minReais), max: toCents(maxReais) })
      setPage(1)
    }, 500)
    return () => clearTimeout(t)
  }, [minReais, maxReais])

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
  if (statusFilter !== 'todos') params.set('status', statusFilter)
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
  if (priceRange.min != null) params.set('minTotal', String(priceRange.min))
  if (priceRange.max != null) params.set('maxTotal', String(priceRange.max))
  const key = `/api/orders?${params.toString()}`

  const { data, mutate } = useSWR<PaginatedOrders>(key, fetcher, {
    fallbackData: initial,
    keepPreviousData: true,
  })

  const orders = data?.orders ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  function changeStatus(value: OrderStatus | 'todos') {
    setStatusFilter(value)
    setPage(1)
  }

  async function updateStatus(id: string, status: OrderStatus) {
    setStatusError(null)
    const response = await adminFetch(`/api/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as {
        error?: string
      } | null
      setStatusError(
        data?.error ?? 'Não foi possível alterar o status do pedido.',
      )
    }
    await mutate()
  }

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(page * PAGE_SIZE, total)

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">Pedidos</h1>
        <p className="text-texto-suave">
          {total === 0
            ? 'Nenhum pedido.'
            : `Mostrando ${rangeStart}–${rangeEnd} de ${plural(total, 'pedido')}.`}
        </p>
      </header>

      {statusError && (
        <p role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {statusError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
          <Input
            aria-label="Buscar por cliente"
            placeholder="Buscar por cliente ou telefone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <NativeSelect
          aria-label="Filtrar por status"
          value={statusFilter}
          onChange={(e) => changeStatus(e.target.value as OrderStatus | 'todos')}
          className="w-44"
        >
          <option value="todos">Todos os status</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </NativeSelect>

        {/* Faixa de valor total do pedido (reais). */}
        <div className="flex items-center gap-2">
          <Input
            aria-label="Valor mínimo"
            inputMode="numeric"
            placeholder="R$ mín"
            value={minReais}
            onChange={(e) => setMinReais(e.target.value)}
            className="w-24"
          />
          <span className="text-texto-suave">–</span>
          <Input
            aria-label="Valor máximo"
            inputMode="numeric"
            placeholder="R$ máx"
            value={maxReais}
            onChange={(e) => setMaxReais(e.target.value)}
            className="w-24"
          />
        </div>

        {/* Toggle card/lista. Agrupado como um só controle segmentado. */}
        <div
          className="ml-auto inline-flex overflow-hidden rounded-lg border border-border"
          role="group"
          aria-label="Modo de exibição"
        >
          <button
            type="button"
            onClick={() => changeView('card')}
            aria-pressed={view === 'card'}
            title="Ver como cards"
            className={cn(
              'flex size-9 items-center justify-center transition-colors',
              view === 'card'
                ? 'bg-vinho text-primary-foreground'
                : 'text-texto-suave hover:bg-creme',
            )}
          >
            <LayoutGrid className="size-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => changeView('lista')}
            aria-pressed={view === 'lista'}
            title="Ver como lista"
            className={cn(
              'flex size-9 items-center justify-center border-l border-border transition-colors',
              view === 'lista'
                ? 'bg-vinho text-primary-foreground'
                : 'text-texto-suave hover:bg-creme',
            )}
          >
            <ListIcon className="size-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {orders.length === 0 ? (
        /*
         * Dois vazios diferentes: "a loja ainda não vendeu" é um fato sem ação
         * possível aqui; "o filtro não achou nada" tem uma saída óbvia, e
         * tratar os dois com a mesma frase deixa o lojista sem saber qual é.
         */
        total === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="Nenhum pedido ainda"
            description="Quando alguém comprar na sua loja, o pedido aparece aqui com os itens, o endereço e o status da entrega."
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title="Nenhum pedido com esse filtro"
            description="Tente outro status ou limpe a busca para ver todos os pedidos."
          />
        )
      ) : (
        <ul
          className={cn(
            view === 'card'
              ? 'grid gap-4 lg:grid-cols-2 2xl:grid-cols-3'
              : 'flex flex-col divide-y divide-border border border-border',
          )}
        >
          {orders.map((order) => (
            <OrderItem
              key={order.id}
              order={order}
              view={view}
              expanded={expanded === order.id}
              onToggle={() =>
                setExpanded(expanded === order.id ? null : order.id)
              }
              onUpdateStatus={updateStatus}
              productImages={productImages}
            />
          ))}
        </ul>
      )}

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />
    </div>
  )
}

/**
 * Um pedido, em card ou linha. O RESUMO muda entre os dois modos; o grupo de
 * ações (WhatsApp, próximo status, expandir) e o detalhe expandido são
 * idênticos e ficam uma vez só — duplicar ~190 linhas por modo seria um
 * passivo de manutenção.
 */
function OrderItem({
  order,
  view,
  expanded,
  onToggle,
  onUpdateStatus,
  productImages,
}: {
  order: PaginatedOrders['orders'][number]
  view: ViewMode
  expanded: boolean
  onToggle: () => void
  onUpdateStatus: (id: string, status: OrderStatus) => void
  productImages: Record<string, string | undefined>
}) {
  const next = NEXT_STATUS[order.status]
  const aberto = expanded
  const capa = productImages[order.items[0]?.productId]

  const actions = (
    <div className="flex items-center gap-2">
            <a
              href={waLink(order.customerPhone)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Falar com ${order.customerName} no WhatsApp`}
              title={order.customerPhone}
              className="inline-flex size-9 items-center justify-center border border-border text-texto-suave transition-colors hover:border-musgo hover:text-musgo"
            >
              <MessageCircle className="size-4" strokeWidth={1.5} />
            </a>
            {next && (
              <Button size="sm" onClick={() => onUpdateStatus(order.id, next)}>
                {NEXT_LABEL[order.status]}
              </Button>
            )}
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={aberto}
              aria-label={aberto ? 'Fechar detalhes' : 'Ver detalhes'}
              className="inline-flex size-9 items-center justify-center border border-border text-texto-suave transition-colors hover:border-vinho hover:text-vinho"
            >
              <ChevronDown
                className={`size-4 transition-transform ${aberto ? 'rotate-180' : ''}`}
                strokeWidth={1.5}
              />
            </button>
          </div>
  )

  if (view === 'lista') {
    return (
      <li className="flex flex-col bg-background">
        <div className="flex flex-wrap items-center gap-4 px-4 py-3">
          <span className="relative size-10 shrink-0 overflow-hidden bg-muted">
            {capa ? (
              <SmartImage src={capa} alt="" fill sizes="40px" className="object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center text-texto-suave">
                <ImageOff className="size-3.5" strokeWidth={1.5} />
              </span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{order.customerName}</p>
            <p className="text-xs text-texto-suave">
              {formatDateTime(order.createdAt)} ·{' '}
              {plural(order.items.length, 'item', 'itens')}
              {order.deliveryDate
                ? ` \u00b7 entrega ${formatDeliveryDate(order.deliveryDate)}`
                : ''}
            </p>
          </div>

          <Badge variant={STATUS_VARIANT[order.status]}>
            {ORDER_STATUS_LABELS[order.status]}
          </Badge>
          <span className="w-24 text-right font-medium text-bordo">
            {formatCurrency(order.total)}
          </span>

          {actions}
        </div>

      {expanded && (
        <div className="border-t border-border px-5 py-4 text-sm">
          <div className="grid gap-4">
            <div>
              <p className="mb-1 font-medium text-foreground">Itens</p>
              <ul className="space-y-1 text-texto-suave">
                {order.items.map((item) => (
                  <li key={`${item.productId}:${item.variantLabel ?? ''}`}>
                    {item.quantity}× {item.name}
                    {item.variantLabel ? ` (${item.variantLabel})` : ''} —{' '}
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 font-medium text-foreground">
                {order.deliveryMethod === 'retirada' ? 'Retirada' : 'Entrega'}
              </p>
              {order.deliveryMethod === 'retirada' && order.pickupPoint ? (
                <address className="not-italic text-texto-suave">
                  {order.pickupPoint.name}
                  <br />
                  {order.pickupPoint.address}
                  <br />
                  Tel: {order.customerPhone}
                </address>
              ) : order.address ? (
                <address className="not-italic text-texto-suave">
                  {order.address.recipientName}
                  <br />
                  {order.address.street}, {order.address.number}
                  {order.address.complement
                    ? ` — ${order.address.complement}`
                    : ''}
                  <br />
                  {order.address.neighborhood} · {order.address.city}/
                  {order.address.state}
                  <br />
                  CEP {order.address.zipCode}
                  <br />
                  Tel: {order.customerPhone}
                </address>
              ) : null}
              {order.giftCard?.message && (
                <p className="mt-2 rounded-md bg-creme/60 px-2 py-1.5 text-xs text-texto-suave">
                  🎁 Cartão: “{order.giftCard.message}”
                  {order.giftCard.to ? ` — para ${order.giftCard.to}` : ''}
                  {order.giftCard.from ? `, de ${order.giftCard.from}` : ''}
                </p>
              )}
            </div>
          </div>
          <PaymentReconciliationAlert order={order} />

          {/*
            Mudança arbitrária de status fica AQUI, atrás de um clique
            para abrir o pedido — e não solta na lista, onde um toque
            errado alterava um pedido real sem confirmação.
          */}
          <div className="mt-4 border-t border-border pt-4">
            <label
              htmlFor={`status-${order.id}`}
              className="mb-1 block text-xs text-texto-suave"
            >
              Alterar status manualmente
            </label>
            <NativeSelect
              id={`status-${order.id}`}
              value={order.status}
              onChange={(e) => {
                const novo = e.target.value as OrderStatus
                if (
                  novo === 'cancelado' &&
                  !window.confirm(cancelConfirmation(order))
                ) {
                  return
                }
                onUpdateStatus(order.id, novo)
              }}
              className="w-full sm:w-56"
            >
              {allowedManualStatuses(order.status).map((s) => (
                <option key={s} value={s}>
                  {ORDER_STATUS_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}
      </li>
    )
  }

  return (
    <li className="flex flex-col border border-border bg-background">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {order.customerName}
            </p>
            <p className="text-xs text-texto-suave">
              {formatDateTime(order.createdAt)} ·{' '}
              {plural(order.items.length, 'item', 'itens')}
            </p>
          </div>
          <Badge variant={STATUS_VARIANT[order.status]}>
            {ORDER_STATUS_LABELS[order.status]}
          </Badge>
        </div>

        <ul className="flex flex-wrap gap-2">
          {order.items.slice(0, 5).map((item) => {
            const img = productImages[item.productId]
            return (
              <li
                key={`${item.productId}:${item.variantLabel ?? ''}`}
                title={`${item.quantity}\u00d7 ${item.name}`}
                className="relative size-11 shrink-0 overflow-hidden bg-muted"
              >
                {img ? (
                  <SmartImage src={img} alt="" fill sizes="44px" className="object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-texto-suave">
                    <ImageOff className="size-3.5" strokeWidth={1.5} />
                  </span>
                )}
                {item.quantity > 1 && (
                  <span className="absolute bottom-0 right-0 bg-tinta px-1 text-[0.5625rem] font-medium text-creme">
                    {item.quantity}
                  </span>
                )}
              </li>
            )
          })}
          {order.items.length > 5 && (
            <li className="flex size-11 shrink-0 items-center justify-center bg-muted text-[0.625rem] text-texto-suave">
              +{order.items.length - 5}
            </li>
          )}
        </ul>

        {(order.deliveryDate || order.deliveryTimeWindow) && (
          <p className="flex items-center gap-2 text-xs text-texto-suave">
            <CalendarClock className="size-3.5 shrink-0" strokeWidth={1.5} />
            {formatDeliveryDate(order.deliveryDate)}
            {order.deliveryTimeWindow ? ` \u00b7 ${order.deliveryTimeWindow}` : ''}
            {order.deliveryMethod === 'retirada' ? ' \u00b7 retirada' : ''}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
          <span className="font-heading text-xl text-bordo">
            {formatCurrency(order.total)}
          </span>
          {actions}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border px-5 py-4 text-sm">
          <div className="grid gap-4">
            <div>
              <p className="mb-1 font-medium text-foreground">Itens</p>
              <ul className="space-y-1 text-texto-suave">
                {order.items.map((item) => (
                  <li key={`${item.productId}:${item.variantLabel ?? ''}`}>
                    {item.quantity}× {item.name}
                    {item.variantLabel ? ` (${item.variantLabel})` : ''} —{' '}
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 font-medium text-foreground">
                {order.deliveryMethod === 'retirada' ? 'Retirada' : 'Entrega'}
              </p>
              {order.deliveryMethod === 'retirada' && order.pickupPoint ? (
                <address className="not-italic text-texto-suave">
                  {order.pickupPoint.name}
                  <br />
                  {order.pickupPoint.address}
                  <br />
                  Tel: {order.customerPhone}
                </address>
              ) : order.address ? (
                <address className="not-italic text-texto-suave">
                  {order.address.recipientName}
                  <br />
                  {order.address.street}, {order.address.number}
                  {order.address.complement
                    ? ` — ${order.address.complement}`
                    : ''}
                  <br />
                  {order.address.neighborhood} · {order.address.city}/
                  {order.address.state}
                  <br />
                  CEP {order.address.zipCode}
                  <br />
                  Tel: {order.customerPhone}
                </address>
              ) : null}
              {order.giftCard?.message && (
                <p className="mt-2 rounded-md bg-creme/60 px-2 py-1.5 text-xs text-texto-suave">
                  🎁 Cartão: “{order.giftCard.message}”
                  {order.giftCard.to ? ` — para ${order.giftCard.to}` : ''}
                  {order.giftCard.from ? `, de ${order.giftCard.from}` : ''}
                </p>
              )}
            </div>
          </div>
          <PaymentReconciliationAlert order={order} />

          {/*
            Mudança arbitrária de status fica AQUI, atrás de um clique
            para abrir o pedido — e não solta na lista, onde um toque
            errado alterava um pedido real sem confirmação.
          */}
          <div className="mt-4 border-t border-border pt-4">
            <label
              htmlFor={`status-${order.id}`}
              className="mb-1 block text-xs text-texto-suave"
            >
              Alterar status manualmente
            </label>
            <NativeSelect
              id={`status-${order.id}`}
              value={order.status}
              onChange={(e) => {
                const novo = e.target.value as OrderStatus
                if (
                  novo === 'cancelado' &&
                  !window.confirm(cancelConfirmation(order))
                ) {
                  return
                }
                onUpdateStatus(order.id, novo)
              }}
              className="w-full sm:w-56"
            >
              {allowedManualStatuses(order.status).map((s) => (
                <option key={s} value={s}>
                  {ORDER_STATUS_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}
    </li>
  )
}

function PaymentReconciliationAlert({ order }: { order: Order }) {
  if (order.refundStatus === 'refunded') {
    return (
      <p className="mt-4 border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
        Reembolso integral confirmado no Mercado Pago
        {order.gatewayRefundId ? ` · ${order.gatewayRefundId}` : ''}.
      </p>
    )
  }
  if (order.refundStatus === 'processing') {
    return (
      <p role="status" className="mt-4 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Reembolso em processamento. O atendimento está bloqueado até a confirmação.
      </p>
    )
  }
  if (order.paymentFallbackUsed) {
    return (
      <p
        role="status"
        className="mt-4 flex gap-2 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
      >
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Mercado Pago indisponível: a política da loja gerou Pix direto e a
          confirmação deste pedido é manual.
          {order.paymentInitializationLastError
            ? ` Motivo: ${order.paymentInitializationLastError}`
            : ''}
        </span>
      </p>
    )
  }
  if (!order.paymentReconciliationIssue && order.refundStatus !== 'failed') {
    return null
  }
  const messages: Record<string, string> = {
    approved_after_order_cancelled:
      'Pagamento aprovado depois do cancelamento. Escolha “Cancelado” novamente para solicitar o reembolso.',
    payment_failed_after_fulfillment_started:
      'O pagamento falhou depois que o atendimento avançou. Interrompa a entrega e confira o gateway.',
    refund_failed:
      'O reembolso falhou e o pedido não foi cancelado. Escolha “Cancelado” novamente para tentar com segurança.',
    refund_completed_order_not_cancelled:
      'O gateway confirmou o reembolso, mas o cancelamento local não terminou. Escolha “Cancelado” novamente.',
    payment_initialization_failed:
      'A cobrança ainda não foi criada. O retry automático está agendado; não avance o atendimento até aparecer a instrução de pagamento.',
  }
  const message =
    messages[order.paymentReconciliationIssue ?? ''] ??
    'Existe uma divergência financeira que precisa de revisão.'
  return (
    <p
      role="alert"
      className="mt-4 flex gap-2 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {message}
        {order.refundLastError ? ` Motivo: ${order.refundLastError}` : ''}
      </span>
    </p>
  )
}
