'use client'

import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { FieldError } from '@/components/ui/field-error'
import { productSchema, type ProductFormValues } from '@/lib/validations/product'
import { CATEGORY_LABELS, PRODUCT_CATEGORIES, type Product } from '@/types/product'
import { ProductImagesField } from './product-images-field'

interface ProductFormProps {
  product?: Product | null
  onSubmit: (values: ProductFormValues) => Promise<void>
  submitting: boolean
  /** Teto de fotos por produto do plano da loja. */
  maxImages: number
}

export function ProductForm({
  product,
  onSubmit,
  submitting,
  maxImages,
}: ProductFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product
      ? {
          sku: product.sku ?? '',
          barcode: product.barcode ?? '',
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
          variants: product.variants ?? [],
          ncm: product.ncm ?? '',
          cest: product.cest ?? '',
          origem: product.origem ?? '',
          cfop: product.cfop ?? '',
          csosn: product.csosn ?? '',
          cst: product.cst ?? '',
          unidade: product.unidade ?? 'UN',
        }
      : {
          sku: '',
          barcode: '',
          category: 'romance',
          images: [],
          price: 0,
          stock: 0,
          lowStockThreshold: 3,
          isActive: true,
          isFeatured: false,
          variants: [],
          ncm: '', cest: '', origem: '', cfop: '', csosn: '', cst: '', unidade: 'UN',
        },
  })

  const variantsField = useFieldArray({ control, name: 'variants' })
  // `useWatch` (e não `watch`): compatível com o React Compiler.
  const images = useWatch({ control, name: 'images' })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <Label htmlFor="name">Nome</Label>
        <Input id="name" {...register('name')} />
        <FieldError message={errors.name?.message} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="sku">SKU interno</Label>
          <Input id="sku" placeholder="BUQ-001" {...register('sku')} />
          <FieldError message={errors.sku?.message} />
        </div>
        <div>
          <Label htmlFor="barcode">Código de barras (EAN/GTIN)</Label>
          <Input id="barcode" inputMode="numeric" placeholder="7891234567895" {...register('barcode')} />
          <FieldError message={errors.barcode?.message} />
        </div>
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

      {/* ─── Variações (tamanho/cor) ─── */}
      <div className="space-y-2 rounded-lg border border-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <Label>Variações (opcional)</Label>
            <p className="text-xs text-muted-foreground">
              Ex.: tamanhos P/M/G ou cores, cada uma com preço próprio. O
              estoque é compartilhado entre as variações.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => variantsField.append({ label: '', price: 0 })}
            disabled={variantsField.fields.length >= 12}
          >
            <Plus className="size-3.5" />
            Adicionar
          </Button>
        </div>
        {variantsField.fields.map((field, index) => (
          <div key={field.id} className="flex items-start gap-2">
            <div className="flex-1">
              <Input
                placeholder="Nome (ex.: M)"
                aria-label={`Nome da variação ${index + 1}`}
                {...register(`variants.${index}.label`)}
              />
              <FieldError message={errors.variants?.[index]?.label?.message} />
            </div>
            <div className="flex-1">
              <Input
                type="number"
                placeholder="Preço (centavos)"
                aria-label={`Preço da variação ${index + 1}`}
                {...register(`variants.${index}.price`, { valueAsNumber: true })}
              />
              <FieldError message={errors.variants?.[index]?.price?.message} />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => variantsField.remove(index)}
              aria-label={`Remover variação ${index + 1}`}
            >
              <Trash2 className="size-4 text-destructive" />
            </Button>
          </div>
        ))}
        <FieldError message={errors.variants?.root?.message ?? errors.variants?.message} />
      </div>

      <ProductImagesField
        value={images ?? []}
        onChange={(urls) => setValue('images', urls, { shouldValidate: true })}
        maxImages={maxImages}
        error={errors.images?.message ?? errors.images?.root?.message}
      />

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-2 font-semibold text-bordo">Tributação fiscal</legend>
        <p className="mb-3 text-xs text-muted-foreground">
          Preencha com orientação do contador. Campos incompletos impedem a transmissão, mas não o cadastro.
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([
            ['ncm', 'NCM (8 dígitos)'], ['cest', 'CEST'], ['origem', 'Origem (0–8)'],
            ['cfop', 'CFOP'], ['csosn', 'CSOSN'], ['cst', 'CST'], ['unidade', 'Unidade'],
          ] as const).map(([name, label]) => (
            <div key={name}>
              <Label htmlFor={name}>{label}</Label>
              <Input id={name} {...register(name)} />
              <FieldError message={errors[name]?.message} />
            </div>
          ))}
        </div>
      </fieldset>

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
