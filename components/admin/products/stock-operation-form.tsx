import type { FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import type { StockFormState } from './stock-model'

export function StockOperationForm({ form, patch, submitting, error, onSubmit }: {
  form: StockFormState; patch: (value: Partial<StockFormState>) => void; submitting: boolean;
  error: string | null; onSubmit: () => Promise<void>
}) {
  const tx = useTranslations('admin.products')
  const isAdjust = form.action === 'adjust', isRestock = form.action === 'restock'
  const submit = (event: FormEvent) => { event.preventDefault(); void onSubmit() }
  return <form onSubmit={submit} className="space-y-3">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div><Label htmlFor="stock-action">{tx('stock.operation')}</Label><NativeSelect id="stock-action" value={form.action}
        onChange={(event) => patch({ action: event.target.value as StockFormState['action'] })}>
        <option value="restock">{tx('stock.entry')}</option><option value="adjust">{tx('stock.adjust')}</option><option value="loss">{tx('stock.loss')}</option>
      </NativeSelect></div>
      <div><Label htmlFor="stock-amount">{isAdjust ? tx('stock.variation') : 'Quantidade'}</Label>
        <Input id="stock-amount" type="number" value={form.amount} onChange={(event) => patch({ amount: event.target.value })}
          placeholder={isAdjust ? 'ex: -2' : 'ex: 10'} /></div>
    </div>
    {isRestock && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div><Label htmlFor="stock-expires">{tx('stock.lotExpiry')}</Label><Input id="stock-expires" type="date" value={form.expiresAt}
        onChange={(event) => patch({ expiresAt: event.target.value })} /></div>
      <div><Label htmlFor="stock-cost">{tx('stock.unitCost')}</Label><Input id="stock-cost" type="number" value={form.cost}
        onChange={(event) => patch({ cost: event.target.value })} placeholder={tx('stock.unitCostPlaceholder')} /></div>
    </div>}
    <div><Label htmlFor="stock-note">{tx('stock.note')}</Label><Input id="stock-note" value={form.note}
      onChange={(event) => patch({ note: event.target.value })}
      placeholder={isAdjust ? tx('stock.count') : form.action === 'loss' ? 'Flores murchas' : 'Compra do fornecedor'} /></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" disabled={submitting}>{submitting && <LoaderCircle className="size-4 animate-spin" />}Registrar</Button>
  </form>
}
