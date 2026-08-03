export type StockAction = 'restock' | 'adjust' | 'loss'
export type MovementType = 'venda' | 'entrada' | 'ajuste' | 'perda'

export interface StockMovement {
  id: string; type: MovementType; delta: number; resultingStock: number; note: string; by: string; createdAt: string
}
export interface StockLot {
  id: string; quantity: number; initialQuantity: number; expiresAt: string | null; cost: number | null;
  note: string; by: string; createdAt: string
}
export interface StockFormState { action: StockAction; amount: string; note: string; expiresAt: string; cost: string }

export const INITIAL_STOCK_FORM: StockFormState = { action: 'restock', amount: '', note: '', expiresAt: '', cost: '' }
export const MOVEMENT_LABELS: Record<MovementType, string> = {
  venda: 'Venda', entrada: 'Entrada', ajuste: 'Ajuste', perda: 'Perda',
}
export const MOVEMENT_VARIANTS: Record<MovementType, 'rosa' | 'dourado' | 'vinho' | 'esgotado'> = {
  entrada: 'rosa', venda: 'dourado', ajuste: 'vinho', perda: 'esgotado',
}

export function stockPayload(form: StockFormState): { ok: false; error: string } | { ok: true; body: Record<string, unknown> } {
  const amount = Number(form.amount)
  const isAdjust = form.action === 'adjust'
  if (!Number.isInteger(amount) || (isAdjust ? amount === 0 : amount <= 0)) {
    return { ok: false, error: isAdjust ? 'Informe uma variação inteira ≠ 0.' : 'Informe uma quantidade inteira positiva.' }
  }
  if (form.action === 'restock') {
    const cost = form.cost ? Number(form.cost) : undefined
    if (cost !== undefined && (!Number.isInteger(cost) || cost < 0)) {
      return { ok: false, error: 'Informe um custo inteiro em centavos.' }
    }
    return { ok: true, body: {
      action: form.action, quantity: amount, note: form.note,
      expiresAt: form.expiresAt || undefined, cost,
    } }
  }
  return { ok: true, body: isAdjust
    ? { action: form.action, delta: amount, note: form.note }
    : { action: form.action, quantity: amount, note: form.note } }
}

export function daysUntil(iso: string, now = Date.now()) {
  return Math.ceil((new Date(iso).getTime() - now) / 86_400_000)
}
