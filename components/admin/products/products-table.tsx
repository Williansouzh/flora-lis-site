import { Boxes, ImageOff, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { SmartImage } from '@/components/ui/smart-image'
import { formatCurrency } from '@/lib/utils/format'
import { type Product } from '@/types/product'
import { isLowStock, marginBand, marginPct } from './product-model'
import { availableOf, isSoldOut } from '@/lib/product-availability'
import { useTranslations } from 'next-intl'

interface Props {
  products: Product[]
  onStock: (product: Product) => void
  onEdit: (product: Product) => void
  onDelete: (product: Product) => void
}

export function ProductsTable({ products, onStock, onEdit, onDelete }: Props) {
  const t = useTranslations('admin.products')
  const tc = useTranslations('products')
  return <div className="overflow-x-auto rounded-md border border-border bg-card">
    <table className="w-full min-w-[580px] text-left text-sm md:min-w-[720px]">
      <thead className="border-b border-border bg-muted/60 text-muted-foreground"><tr>
        {(['product', 'category', 'price', 'margin', 'stock', 'status'] as const).map((label) =>
          <th key={label} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide ${label === 'category' || label === 'margin' ? 'hidden md:table-cell' : ''}`}>{t(`table.${label}`)}</th>)}
        <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide">{t('table.actions')}</th>
      </tr></thead>
      <tbody className="divide-y divide-border">{products.map((product) => {
        const margin = marginPct(product)
        const band = margin === null ? null : marginBand(margin)
        return <tr key={product.id}>
          <td className="px-4 py-3"><div className="flex items-center gap-3">
            <span className="relative block size-10 shrink-0 overflow-hidden bg-muted">
              {product.images[0] ? <SmartImage src={product.images[0]} alt="" fill sizes="40px" className="object-cover" />
                : <span className="flex h-full items-center justify-center text-texto-suave"><ImageOff className="size-3.5" strokeWidth={1.5} /></span>}
            </span><span className="font-medium text-foreground">{product.name}</span>
          </div></td>
          <td className="hidden px-4 py-3 text-texto-suave md:table-cell">{tc(`categories.${product.category}`)}</td>
          <td className="px-4 py-3 text-foreground">{formatCurrency(product.discountPrice ?? product.price)}</td>
          <td className="hidden px-4 py-3 md:table-cell">{margin === null
            ? <span className="text-texto-suave" title={t('table.noCost')}>—</span>
            : <span className={band?.className} title={band?.hint}>{margin}%</span>}</td>
          <td className="px-4 py-3 text-foreground"><span className="inline-flex items-center gap-2">{availableOf(product)}
            {isLowStock(product) && <Badge variant="esgotado">{isSoldOut(product) ? 'Esgotado' : 'Baixo'}</Badge>}
          </span></td>
          <td className="px-4 py-3"><Badge variant={product.isActive ? 'rosa' : 'esgotado'}>{product.isActive ? 'Ativo' : 'Inativo'}</Badge></td>
          <td className="px-4 py-3"><div className="flex justify-end gap-2">
            <Action label={`Gerenciar estoque de ${product.name}`} onClick={() => onStock(product)}><Boxes className="size-4" /></Action>
            <Action label={`Editar ${product.name}`} onClick={() => onEdit(product)}><Pencil className="size-4" /></Action>
            <Action label={`Excluir ${product.name}`} destructive onClick={() => onDelete(product)}><Trash2 className="size-4" /></Action>
          </div></td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function Action({ label, onClick, destructive, children }: {
  label: string; onClick: () => void; destructive?: boolean; children: React.ReactNode
}) {
  return <button type="button" onClick={onClick} aria-label={label}
            className={`rounded-md p-2 text-muted-foreground ${destructive ? 'hover:bg-destructive/10 hover:text-destructive' : 'hover:bg-muted hover:text-foreground'}`}>
    {children}
  </button>
}
