'use client'

import type { Product } from '@/types/product'
import { useTranslations } from 'next-intl'
import { StockHistory } from './products/stock-history'
import { StockOperationForm } from './products/stock-operation-form'
import { useStockManager } from './products/use-stock-manager'

export function StockManager({ product, onChanged }: { product: Product; onChanged: () => void }) {
  const tp = useTranslations('admin.products')
  const manager = useStockManager(product, onChanged)
  return <div className="space-y-6">
    <div className="flex items-center justify-between rounded-lg bg-creme/60 px-4 py-3">
      <span className="text-sm text-texto-suave">{tp('stock.current')}</span>
      <span className="font-heading text-2xl text-bordo">{manager.stock}</span>
    </div>
    <StockOperationForm form={manager.form} patch={manager.patch} submitting={manager.submitting}
      error={manager.error} onSubmit={manager.submit} />
    <StockHistory lots={manager.lots} movements={manager.movements} isLoading={manager.isLoading} />
  </div>
}
