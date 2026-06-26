'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { FieldError } from '@/components/ui/field-error'
import { productSchema, type ProductFormValues } from '@/lib/validations/product'
import { CATEGORY_LABELS, PRODUCT_CATEGORIES, type Product } from '@/types/product'
import { ProductImageField } from './product-image-field'

interface ProductFormProps {
  product?: Product | null
  onSubmit: (values: ProductFormValues) => Promise<void>
  submitting: boolean
}

export function ProductForm({ product, onSubmit, submitting }: ProductFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product
      ? {
          name: product.name,
          slug: product.slug,
          shortDescription: product.shortDescription,
          description: product.description,
          category: product.category,
          price: product.price,
          discountPrice: product.discountPrice ?? undefined,
          cost: product.cost ?? undefined,
          images: product.images,
          stock: product.stock,
          lowStockThreshold: product.lowStockThreshold ?? 3,
          isActive: product.isActive,
          isFeatured: product.isFeatured,
        }
      : {
          category: 'romance',
          images: [],
          price: 0,
          stock: 0,
          lowStockThreshold: 3,
          isActive: true,
          isFeatured: false,
        },
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <Label htmlFor="name">Nome</Label>
        <Input id="name" {...register('name')} />
        <FieldError message={errors.name?.message} />
      </div>

      <div>
        <Label htmlFor="shortDescription">Resumo</Label>
        <Input id="shortDescription" {...register('shortDescription')} />
        <FieldError message={errors.shortDescription?.message} />
      </div>

      <div>
        <Label htmlFor="description">Descrição completa</Label>
        <Textarea id="description" rows={3} {...register('description')} />
        <FieldError message={errors.description?.message} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="category">Categoria</Label>
          <NativeSelect id="category" {...register('category')}>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </NativeSelect>
          <FieldError message={errors.category?.message} />
        </div>
        <div>
          <Label htmlFor="stock">Estoque</Label>
          <Input
            id="stock"
            type="number"
            {...register('stock', { valueAsNumber: true })}
          />
          <FieldError message={errors.stock?.message} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="lowStockThreshold">Alerta de estoque baixo (≤)</Label>
          <Input
            id="lowStockThreshold"
            type="number"
            {...register('lowStockThreshold', { valueAsNumber: true })}
          />
          <FieldError message={errors.lowStockThreshold?.message} />
        </div>
        <div>
          <Label htmlFor="cost">Custo unitário (centavos)</Label>
          <Input
            id="cost"
            type="number"
            {...register('cost', {
              setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
            })}
          />
          <FieldError message={errors.cost?.message} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="price">Preço (centavos)</Label>
          <Input
            id="price"
            type="number"
            {...register('price', { valueAsNumber: true })}
          />
          <FieldError message={errors.price?.message} />
        </div>
        <div>
          <Label htmlFor="discountPrice">Preço promo. (centavos)</Label>
          <Input
            id="discountPrice"
            type="number"
            {...register('discountPrice', {
              setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
            })}
          />
          <FieldError message={errors.discountPrice?.message} />
        </div>
      </div>

      <ProductImageField
        value={watch('images')?.[0]}
        onChange={(url) =>
          setValue('images', url ? [url] : [], { shouldValidate: true })
        }
        error={errors.images?.message}
      />

      <div className="flex gap-6">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register('isActive')} className="size-4" />
          Ativo
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register('isFeatured')} className="size-4" />
          Destaque
        </label>
      </div>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          {product ? 'Salvar alterações' : 'Criar produto'}
        </Button>
      </div>
    </form>
  )
}
