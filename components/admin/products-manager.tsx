'use client'

import { Plus, Search } from 'lucide-react'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { ProductForm } from '@/components/admin/product-form'
import { ProductTransfer } from '@/components/admin/product-transfer'
import { StockManager } from '@/components/admin/stock-manager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import type { PaginatedProductsResult } from '@/lib/repositories/product.repository.api'
import type { CategoryAliases } from '@/lib/products/import-csv'
import { plural } from '@/lib/utils/format'
import { ProductAlerts } from './products/product-alerts'
import { ProductsTable } from './products/products-table'
import { useProductsManager } from './products/use-products-manager'
import { useTranslations } from 'next-intl'
import { AdminPageHeader } from './admin-page-header'

export function ProductsManager({ initial, maxImages, categoryAliases, showFiscal = false, showShipping = false }: { initial: PaginatedProductsResult; maxImages: number; categoryAliases: CategoryAliases; showFiscal?: boolean; showShipping?: boolean }) {
  const t = useTranslations('admin.products')
  const manager = useProductsManager(initial)
  return <div className="space-y-6">
    <AdminPageHeader title={t('title')} description={plural(manager.total, 'produto cadastrado', 'produtos cadastrados')} action={
      <>
        <ProductTransfer categoryAliases={categoryAliases} onImported={() => void manager.refresh()} />
        <Button onClick={manager.openCreate}><Plus className="size-4" />{t('new')}</Button>
      </>
    } />
    <div className="relative mt-6 max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={t('search')} placeholder={t('searchPlaceholder')} value={manager.search}
        onChange={(event) => manager.setSearch(event.target.value)} className="pl-9" />
    </div>
    {manager.error && !manager.formOpen && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{manager.error}</p>}
    <ProductAlerts lowStockCount={manager.lowStockCount} expiringLots={manager.expiringLots} />
    <ProductsTable products={manager.products} onStock={manager.setStockProduct} onEdit={manager.openEdit}
      onDelete={(product) => void manager.remove(product)} />
    <AdminPagination page={manager.page} pages={manager.pages} onPageChange={manager.setPage} />
    <Modal open={manager.formOpen} onClose={() => manager.setFormOpen(false)} title={manager.editing ? 'Editar produto' : 'Novo produto'}>
      {manager.error && <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{manager.error}</p>}
      <ProductForm product={manager.editing} onSubmit={manager.submit} submitting={manager.submitting} maxImages={maxImages} showFiscal={showFiscal} showShipping={showShipping} />
    </Modal>
    <Modal open={!!manager.stockProduct} onClose={() => manager.setStockProduct(null)}
      title={manager.stockProduct ? `Estoque — ${manager.stockProduct.name}` : 'Estoque'}>
      {manager.stockProduct && <StockManager product={manager.stockProduct} onChanged={() => void manager.refresh()} />}
    </Modal>
  </div>
}
