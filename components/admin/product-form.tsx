'use client'

import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { FormActions } from '@/components/ui/form-actions'
import { InputCurrency } from '@/components/ui/input-currency'
import { ToggleField } from '@/components/ui/toggle-field'
import { useFormAutosave, readDraft } from '@/hooks/use-form-autosave'
import { productSchema, type ProductFormValues } from '@/lib/validations/product'
import { formatCurrency } from '@/lib/utils/format'
import { PRODUCT_CATEGORIES, type Product } from '@/types/product'
import { ProductImagesField } from './product-images-field'
import { useTranslations } from 'next-intl'
import { FALLBACK_FORMAT_CONTEXT } from '@/lib/i18n/format-context'

interface ProductFormProps {
  product?: Product | null
  onSubmit: (values: ProductFormValues) => Promise<void>
  submitting: boolean
  /** Teto de fotos por produto do plano da loja. */
  maxImages: number
}

/* Campos fiscais: só os nomes. Os rótulos vivem em `form.fiscal.<campo>`. */
const FISCAL_FIELDS = [
  'ncm', 'cest', 'origem', 'cfop', 'csosn', 'cst', 'unidade',
] as const

function ProductPreviewStrip({
  name,
  price,
  discountPrice,
  image,
}: {
  name: string
  price: number | undefined
  discountPrice: number | null | undefined
  image: string | undefined
}) {
  const tx = useTranslations('admin.products')
  const t = useTranslations('admin.products.form')
  const effectivePrice = discountPrice ?? price
  return (
    <div className="flex items-center gap-4 rounded-xl border border-dashed border-border bg-creme/40 p-4">
      <div className="size-16 shrink-0 overflow-hidden rounded-lg border border-border bg-card">
        {image ? (
          // Preview ao vivo com URL arbitrária (upload recente) — <img> simples.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-full object-cover" />
        ) : (
          <div className="size-full bg-muted" />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('preview')}
        </p>
        <p className="truncate font-heading text-lg text-foreground">
          {name || t('previewNamePlaceholder')}
        </p>
        <p className="text-sm">
          {discountPrice != null && price ? (
            <>
              <span className="mr-2 text-muted-foreground line-through">{formatCurrency(price)}</span>
              <span className="font-semibold text-vinho">{formatCurrency(discountPrice)}</span>
            </>
          ) : (
            <span className="font-semibold text-vinho">
              {effectivePrice ? formatCurrency(effectivePrice) : 'R$ 0,00'}
            </span>
          )}
        </p>
      </div>
    </div>
  )
}

export function ProductForm({
  product,
  onSubmit,
  submitting,
  maxImages,
}: ProductFormProps) {
  const tx = useTranslations('admin.products')
  const t = useTranslations('admin.products.form')
  const tc = useTranslations('products')
  const fmt = FALLBACK_FORMAT_CONTEXT
  const draftKey = `product-draft:${product?.id ?? 'new'}`
  const {
    register,
    handleSubmit,
    setValue,
    control,
    watch,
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
          categoryIds: product.categoryIds ?? [],
          price: product.price,
          discountPrice: product.discountPrice ?? undefined,
          cost: product.cost ?? undefined,
          images: product.images,
          stock: product.stock,
          lowStockThreshold: product.lowStockThreshold ?? 3,
          isActive: product.isActive,
          isFeatured: product.isFeatured,
          variants: (product.variants ?? []).map((variant) => ({
            ...variant,
            sku: variant.sku ?? '',
            isActive: variant.isActive ?? true,
            inventoryPolicy: variant.inventoryPolicy ?? 'shared_product',
          })),
          ncm: product.ncm ?? '',
          cest: product.cest ?? '',
          origem: product.origem ?? '',
          cfop: product.cfop ?? '',
          csosn: product.csosn ?? '',
          cst: product.cst ?? '',
          unidade: product.unidade ?? 'UN',
        }
      : readDraft<ProductFormValues>(draftKey) ?? {
          sku: '',
          barcode: '',
          category: 'romance',
          categoryIds: [],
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

  // Não usar a chave padrão `id`: ela sobrescreveria o ID de domínio da
  // variant durante o round-trip do React Hook Form.
  const variantsField = useFieldArray({
    control,
    name: 'variants',
    keyName: 'fieldKey',
  })
  // `useWatch` (e não `watch`): compatível com o React Compiler.
  const images = useWatch({ control, name: 'images' })
  const name = useWatch({ control, name: 'name' })
  const price = useWatch({ control, name: 'price' })
  const discountPrice = useWatch({ control, name: 'discountPrice' })
  const isActive = useWatch({ control, name: 'isActive' })
  const isFeatured = useWatch({ control, name: 'isFeatured' })

  // Rascunho só faz sentido em cadastro novo — editar um produto existente já
  // parte de dados salvos, então autosave local ficaria sempre redundante.
  const { savedAt, clearDraft } = useFormAutosave(draftKey, watch, !product)

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(values)
        clearDraft()
      })}
      className="space-y-6"
    >
      {(product?.categoryIds ?? []).map((categoryId, index) => (
        <input
          key={categoryId}
          type="hidden"
          {...register(`categoryIds.${index}`)}
        />
      ))}
      <ProductPreviewStrip name={name} price={price} discountPrice={discountPrice} image={images?.[0]} />

      <FormSection title={t('basics.title')} description={t('basics.description')}>
        <FormGrid>
          <FormGridItem span={8}>
            <FormField id="name" label={t('basics.name')} required error={errors.name?.message}>
              <Input placeholder={t('basics.namePlaceholder')} {...register('name')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="category" label={t('basics.category')} required error={errors.category?.message}>
              <NativeSelect {...register('category')}>
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{tc(`categories.${c}`)}</option>
                ))}
              </NativeSelect>
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="sku" label={t('pricing.sku')} helper={t('pricing.skuHelper')} error={errors.sku?.message}>
              <Input placeholder={t('pricing.skuPlaceholder')} {...register('sku')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="barcode" label={t('basics.barcode')} helper={t('basics.barcodeHelper')} error={errors.barcode?.message}>
              <Input inputMode="numeric" placeholder="7891234567895" {...register('barcode')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={12}>
            <FormField id="shortDescription" label={tx('summary')} required helper={tx('summaryHint')} error={errors.shortDescription?.message}>
              <Input placeholder={t('basics.descriptionPlaceholder')} {...register('shortDescription')} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={12}>
            <FormField id="description" label={t('basics.description_')} required error={errors.description?.message}>
              <Textarea rows={4} {...register('description')} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title={t('pricing.title')} description={t('pricing.description')}>
        <FormGrid>
          <FormGridItem span={4}>
            <FormField id="price" label={t('pricing.price')} required error={errors.price?.message}>
              <Controller
                control={control}
                name="price"
                render={({ field }) => (
                  <InputCurrency value={field.value} onChange={(cents) => field.onChange(cents ?? 0)} onBlur={field.onBlur} />
                )}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="discountPrice" label={t('pricing.discountPrice')} helper={t('pricing.discountHelper')} error={errors.discountPrice?.message}>
              <Controller
                control={control}
                name="discountPrice"
                render={({ field }) => (
                  <InputCurrency value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
                )}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="cost" label={t('pricing.cost')} helper={t('pricing.costHelper')} error={errors.cost?.message}>
              <Controller
                control={control}
                name="cost"
                render={({ field }) => (
                  <InputCurrency value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
                )}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="stock" label={t('pricing.stock')} required error={errors.stock?.message}>
              <Input type="number" {...register('stock', { valueAsNumber: true })} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="lowStockThreshold" label={t('pricing.lowStockThreshold')} helper={t('pricing.lowStockHelper')} error={errors.lowStockThreshold?.message}>
              <Input type="number" {...register('lowStockThreshold', { valueAsNumber: true })} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection
        title={t('variants.title')}
        description={t('variants.description')}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => variantsField.append({
              label: '',
              price: 0,
              sku: '',
              isActive: true,
              inventoryPolicy: 'shared_product',
            })}
            disabled={variantsField.fields.length >= 12}
          >
            <Plus className="size-3.5" />
            {t('variants.add')}
          </Button>
        }
      >
        {variantsField.fields.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('variants.empty')}</p>
        ) : (
          <div className="space-y-3">
            {variantsField.fields.map((field, index) => (
              <div key={field.fieldKey} className="flex items-start gap-2">
                <input type="hidden" {...register(`variants.${index}.id`)} />
                <input
                  type="hidden"
                  {...register(`variants.${index}.isActive`, {
                    setValueAs: (value) => value === true || value === 'true',
                  })}
                />
                <input
                  type="hidden"
                  {...register(`variants.${index}.inventoryPolicy`)}
                />
                <div className="flex-1">
                  <FormField
                    id={`variant-label-${index}`}
                    label={t('variants.label', { index: index + 1 })}
                    error={errors.variants?.[index]?.label?.message}
                  >
                    <Input placeholder={t('variants.labelPlaceholder')} {...register(`variants.${index}.label`)} />
                  </FormField>
                </div>
                <div className="flex-1">
                  <FormField
                    id={`variant-sku-${index}`}
                    label={t('variants.sku', { index: index + 1 })}
                    error={errors.variants?.[index]?.sku?.message}
                  >
                    <Input
                      placeholder={t('variants.skuPlaceholder')}
                      {...register(`variants.${index}.sku`)}
                    />
                  </FormField>
                </div>
                <div className="flex-1">
                  <FormField
                    id={`variant-price-${index}`}
                    label={t('variants.price', { index: index + 1 })}
                    error={errors.variants?.[index]?.price?.message}
                  >
                    <Controller
                      control={control}
                      name={`variants.${index}.price`}
                      render={({ field: priceField }) => (
                        <InputCurrency
                          value={priceField.value}
                          onChange={(cents) => priceField.onChange(cents ?? 0)}
                          onBlur={priceField.onBlur}
                        />
                      )}
                    />
                  </FormField>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-1"
                  onClick={() => variantsField.remove(index)}
                  aria-label={t('variants.remove', { index: index + 1 })}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        )}
        {(errors.variants?.root?.message ?? errors.variants?.message) && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {errors.variants?.root?.message ?? errors.variants?.message}
          </p>
        )}
      </FormSection>

      <FormSection title={t('images.title')} description={t('images.description')}>
        <ProductImagesField
          value={images ?? []}
          onChange={(urls) => setValue('images', urls, { shouldValidate: true })}
          maxImages={maxImages}
          error={errors.images?.message ?? errors.images?.root?.message}
        />
      </FormSection>

      <FormSection title={t('visibility.title')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <ToggleField
            id="isActive"
            label={t('visibility.active')}
            description={t('visibility.activeDescription')}
            checked={isActive}
            onCheckedChange={(checked) => setValue('isActive', checked)}
          />
          <ToggleField
            id="isFeatured"
            label={t('visibility.featured')}
            description={t('visibility.featuredDescription')}
            checked={isFeatured}
            onCheckedChange={(checked) => setValue('isFeatured', checked)}
          />
        </div>
      </FormSection>

      <FormSection
        title={t('fiscal.title')}
        description={t('fiscal.description')}
      >
        <FormGrid>
          {FISCAL_FIELDS.map((field) => (
            <FormGridItem key={field} span={3}>
              <FormField
                id={field}
                label={t(`fiscal.${field}`)}
                error={errors[field]?.message}
              >
                <Input {...register(field)} />
              </FormField>
            </FormGridItem>
          ))}
        </FormGrid>
      </FormSection>

      <FormActions
        status={
          savedAt
            ? t('draftSaved', {
                time: new Intl.DateTimeFormat(fmt.locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: fmt.timeZone,
                }).format(savedAt),
              })
            : undefined
        }
      >
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          {product ? 'Salvar alterações' : 'Criar produto'}
        </Button>
      </FormActions>
    </form>
  )
}
