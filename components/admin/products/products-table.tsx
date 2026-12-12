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
  return (
    <>
      {/* Mobile: cards empilhados sem scroll horizontal */}
      <ul className="space-y-3 md:hidden">
        {products.map((product) => (
          <li key={product.id} className="rounded-md border border-border bg-card p-3.5">
            <div className="flex items-start gap-3">
              <span className="relative block size-12 shrink-0 overflow-hidden rounded bg-muted">
                {product.images[0] ? (
                  <SmartImage src={product.images[0]} alt="" fill sizes="48px" className="object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-texto-suave">
                    <ImageOff className="size-4" strokeWidth={1.5} />
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 text-sm font-medium text-foreground">{product.name}</p>
                  <Badge variant={product.isActive ? 'rosa' : 'esgotado'} className="shrink-0">
                    {product.isActive ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-texto-suave">{tc(`categories.${product.category}`)}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <strong className="tabular-nums text-foreground">
                  {formatCurrency(product.discountPrice ?? product.price)}
                </strong>
                <span className="inline-flex items-center gap-1.5 text-xs text-texto-suave">
                  Est.: <strong className="text-foreground">{availableOf(product)}</strong>
                  {isLowStock(product) && (
                    <Badge variant="esgotado">{isSoldOut(product) ? 'Esgotado' : 'Baixo'}</Badge>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Action label={`Gerenciar estoque de ${product.name}`} onClick={() => onStock(product)}>
                  <Boxes className="size-4" />
                </Action>
                <Action label={`Editar ${product.name}`} onClick={() => onEdit(product)}>
                  <Pencil className="size-4" />
                </Action>
                <Action label={`Excluir ${product.name}`} destructive onClick={() => onDelete(product)}>
                  <Trash2 className="size-4" />
                </Action>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop: tabela completa */}
      <div className="hidden overflow-x-auto rounded-md border border-border bg-card md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-muted/60 text-muted-foreground"><tr>
            {(['product', 'category', 'price', 'margin', 'stock', 'status'] as const).map((label) =>
              <th key={label} className="px-4 py-3 text-xs font-semibold uppercase tracking-wide">{t(`table.${label}`)}</th>)}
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
              <td className="px-4 py-3 text-texto-suave">{tc(`categories.${product.category}`)}</td>
              <td className="px-4 py-3 text-foreground">{formatCurrency(product.discountPrice ?? product.price)}</td>
              <td className="px-4 py-3">{margin === null
                ? <span className="text-texto-suave" title={t('table.noCost')}>—</span>
                : <span className={band?.className} title={band?.hint}>{margin}%</span>}</td>
              <td className="px-4 py-3 text-foreground"><span className="inline-flex items-center gap-2">{availableOf(product)}
                {isLowStock(product) && <Badge variant="esgotado">{isSoldOut(product) ? 'Esgotado' : 'Baixo'}</Badge>}
              </span></td>
              <td className="px-4 py-3"><Badge variant={product.isActive ? 'rosa' : 'esgotado'}>{product.isActive ? 'Ativo' : 'Inativo'}</Badge></td>
              <td className="px-4 py-3"><div className="flex justify-end gap-1">
                <Action label={`Gerenciar estoque de ${product.name}`} onClick={() => onStock(product)}><Boxes className="size-4" /></Action>
                <Action label={`Editar ${product.name}`} onClick={() => onEdit(product)}><Pencil className="size-4" /></Action>
                <Action label={`Excluir ${product.name}`} destructive onClick={() => onDelete(product)}><Trash2 className="size-4" /></Action>
              </div></td>
            </tr>
          })}</tbody>
        </table>
      </div>
    </>
  )
}

function Action({ label, onClick, destructive, children }: {
  label: string; onClick: () => void; destructive?: boolean; children: React.ReactNode
}) {
  return <button type="button" onClick={onClick} aria-label={label}
            className={`inline-flex size-10 items-center justify-center rounded-md text-muted-foreground sm:size-9 ${destructive ? 'hover:bg-destructive/10 hover:text-destructive' : 'hover:bg-muted hover:text-foreground'}`}>
    {children}
  </button>
}
