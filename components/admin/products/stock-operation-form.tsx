import type { FormEvent } from 'react'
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
  const isAdjust = form.action === 'adjust', isRestock = form.action === 'restock'
  const submit = (event: FormEvent) => { event.preventDefault(); void onSubmit() }
  return <form onSubmit={submit} className="space-y-3">
    <div className="grid grid-cols-2 gap-3">
      <div><Label htmlFor="stock-action">Operação</Label><NativeSelect id="stock-action" value={form.action}
        onChange={(event) => patch({ action: event.target.value as StockFormState['action'] })}>
        <option value="restock">Entrada (reposição)</option><option value="adjust">Ajuste (±)</option><option value="loss">Perda / descarte</option>
      </NativeSelect></div>
      <div><Label htmlFor="stock-amount">{isAdjust ? 'Variação (±)' : 'Quantidade'}</Label>
        <Input id="stock-amount" type="number" value={form.amount} onChange={(event) => patch({ amount: event.target.value })}
          placeholder={isAdjust ? 'ex: -2' : 'ex: 10'} /></div>
    </div>
    {isRestock && <div className="grid grid-cols-2 gap-3">
      <div><Label htmlFor="stock-expires">Validade do lote</Label><Input id="stock-expires" type="date" value={form.expiresAt}
        onChange={(event) => patch({ expiresAt: event.target.value })} /></div>
      <div><Label htmlFor="stock-cost">Custo unit. (centavos)</Label><Input id="stock-cost" type="number" value={form.cost}
        onChange={(event) => patch({ cost: event.target.value })} placeholder="ex: 1500" /></div>
    </div>}
    <div><Label htmlFor="stock-note">Observação (opcional)</Label><Input id="stock-note" value={form.note}
      onChange={(event) => patch({ note: event.target.value })}
      placeholder={isAdjust ? 'Contagem de inventário' : form.action === 'loss' ? 'Flores murchas' : 'Compra do fornecedor'} /></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" disabled={submitting}>{submitting && <LoaderCircle className="size-4 animate-spin" />}Registrar</Button>
  </form>
}
