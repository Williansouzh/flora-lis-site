'use client'

import { useCallback, useState } from 'react'
import { Controller, useFieldArray, useForm, useWatch, type FieldErrors } from 'react-hook-form'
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
import { ProductVideosField } from './product-videos-field'
import { useTranslations } from 'next-intl'
import { FALLBACK_FORMAT_CONTEXT } from '@/lib/i18n/format-context'

/**
 * Resultado do envio. `void` (ou `ok: true`) é sucesso. `ok: false` mantém o
 * formulário aberto e o rascunho intacto; `fieldErrors` são os erros de campo
 * que o SERVIDOR devolveu, para aparecerem junto de cada campo.
 */
export type ProductSubmitResult =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string[]> }

interface ProductFormProps {
  product?: Product | null
  onSubmit: (values: ProductFormValues) => Promise<void | ProductSubmitResult>
  submitting: boolean
  /**
   * A loja usa nota fiscal? Sem isso, NCM/CFOP/CST etc. não aparecem: uma
   * floricultura que não emite nota não tem o que preencher ali.
   */
  showFiscal?: boolean
  /** O plano libera o frete nacional? Só então peso e medidas aparecem. */
  showShipping?: boolean
  /** Teto de fotos por produto do plano da loja. */
  maxImages: number
}

/* Opcionais de controle interno: ficam em "Mais opções". */
const ADVANCED_FIELDS = ['sku', 'barcode', 'cost', 'lowStockThreshold'] as const

/* Campos fiscais: só os nomes. Os rótulos vivem em `form.fiscal.<campo>`. */
const FISCAL_FIELDS = [
  'ncm', 'cest', 'origem', 'cfop', 'csosn', 'cst', 'unidade',
] as const

/**
 * Campo → chave do rótulo em `admin.products.form`.
 *
 * Existe para o resumo de validação poder chamar o campo pelo nome que está na
 * tela. Repetir a chave aqui e no `FormField` é o preço de o React Hook Form
 * identificar o campo por caminho e a tela por rótulo — não há um lugar só que
 * já saiba os dois.
 */
const FIELD_LABEL_KEYS: Record<string, string> = {
  name: 'basics.name',
  category: 'basics.category',
  barcode: 'basics.barcode',
  description: 'basics.description_',
  sku: 'pricing.sku',
  price: 'pricing.price',
  discountPrice: 'pricing.discountPrice',
  cost: 'pricing.cost',
  stock: 'pricing.stock',
  lowStockThreshold: 'pricing.lowStockThreshold',
  ...Object.fromEntries(FISCAL_FIELDS.map((field) => [field, `fiscal.${field}`])),
}

/** Um campo inválido: onde está, como se chama na tela e o que há de errado. */
interface ValidationIssue {
  /** Caminho do React Hook Form: `price`, `variants.0.label`. */
  path: string
  /** `id` do input, para focar. Vazio quando o campo não tem um só. */
  fieldId: string
  label: string
  message: string
}

/**
 * Percorre a árvore de erros do React Hook Form guardando o CAMINHO.
 *
 * A versão anterior só juntava as mensagens. Num formulário com sete seções
 * dentro de um modal que rola, "SKU inválido." não diz se o problema é o SKU
 * do produto ou o da terceira variação — e o campo em falta pode estar quatro
 * telas abaixo, fora de vista. O caminho é o que permite nomear o campo e
 * levar o foco até ele.
 *
 * `ref` é pulado porque é o nó do DOM que o RHF guarda junto do erro; entrar
 * nele renderiza atributos de elemento como se fossem mensagens.
 */
function collectValidationIssues(
  errors: FieldErrors<ProductFormValues>,
  describe: (path: string) => { fieldId: string; label: string },
): ValidationIssue[] {
  const issues: ValidationIssue[] = []

  const visit = (value: unknown, path: string): void => {
    if (!value || typeof value !== 'object') return

    const message = (value as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) {
      issues.push({ path, ...describe(path), message })
      return
    }
    for (const [key, child] of Object.entries(value)) {
      if (key === 'ref' || key === 'type' || key === 'types') continue
      // `root` é o erro do ARRAY inteiro (variações duplicadas, por exemplo) e
      // pertence ao caminho do pai, não a um índice.
      visit(child, key === 'root' || !path ? path || key : `${path}.${key}`)
    }
  }

  visit(errors, '')
  // Mesmo campo pode acumular dois erros; o primeiro é o que o usuário corrige.
  const seen = new Set<string>()
  return issues.filter((issue) => {
    const key = `${issue.path}|${issue.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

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
  showFiscal = false,
  showShipping = false,
}: ProductFormProps) {
  const tx = useTranslations('admin.products')
  const t = useTranslations('admin.products.form')
  const tc = useTranslations('products')
  const ts = useTranslations('admin.shipping.product')
  const fmt = FALLBACK_FORMAT_CONTEXT
  const draftKey = `product-draft:${product?.id ?? 'new'}`
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    watch,
    formState: { errors, isSubmitted },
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
          videos: product.videos ?? [],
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
          weightGrams: product.weightGrams ?? null,
          heightCm: product.heightCm ?? null,
          widthCm: product.widthCm ?? null,
          lengthCm: product.lengthCm ?? null,
        }
      : readDraft<ProductFormValues>(draftKey) ?? {
          sku: '',
          barcode: '',
          category: 'romance',
          categoryIds: [],
          images: [],
          videos: [],
          price: 0,
          stock: 0,
          lowStockThreshold: 3,
          isActive: true,
          isFeatured: false,
          variants: [],
          ncm: '', cest: '', origem: '', cfop: '', csosn: '', cst: '', unidade: 'UN',
          weightGrams: null, heightCm: null, widthCm: null, lengthCm: null,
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
  const videos = useWatch({ control, name: 'videos' })
  const name = useWatch({ control, name: 'name' })
  const price = useWatch({ control, name: 'price' })
  const discountPrice = useWatch({ control, name: 'discountPrice' })
  const isActive = useWatch({ control, name: 'isActive' })
  const isFeatured = useWatch({ control, name: 'isFeatured' })

  // Rascunho só faz sentido em cadastro novo — editar um produto existente já
  // parte de dados salvos, então autosave local ficaria sempre redundante.
  const { savedAt, clearDraft } = useFormAutosave(draftKey, watch, !product)

  /*
   * Caminho do campo → rótulo na tela e `id` do input.
   *
   * O rótulo sai do catálogo, e não do nome técnico do campo: quem lê o
   * resumo procura "Preço promocional" na tela, não `discountPrice`. O `id` é
   * o que o `FormField` já aplica ao input filho, então o foco funciona sem
   * nenhum ref novo.
   */
  const describeField = useCallback(
    (path: string): { fieldId: string; label: string } => {
      const variant = /^variants\.(\d+)\.(label|sku|price)$/.exec(path)
      if (variant) {
        const [, position, field] = variant
        const index = Number(position)
        return {
          fieldId: `variant-${field}-${index}`,
          label: t(`variants.${field}` as 'variants.label', { index: index + 1 }),
        }
      }
      if (path === 'variants') return { fieldId: '', label: t('variants.title') }
      if (path === 'images') return { fieldId: '', label: t('images.title') }
      if (path === 'videos') return { fieldId: '', label: tx('videos.title') }
      if (path === 'shortDescription') return { fieldId: path, label: tx('summary') }

      const key = FIELD_LABEL_KEYS[path]
      // Campo sem rótulo próprio (slug, categoryIds): o caminho é melhor que
      // nada — some do resumo é que não pode.
      return { fieldId: key ? path : '', label: key ? t(key as 'basics.name') : path }
    },
    [t, tx],
  )

  const issues = collectValidationIssues(errors, describeField)

  // Campos que o lojista raramente usa ficam recolhidos. Um erro neles abre o
  // bloco sozinho: um campo inválido escondido seria um envio que "não faz nada".
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const advancedHasError = ADVANCED_FIELDS.some((field) => Boolean(errors[field]))
  // Produto que já tem dado fiscal continua mostrando a seção, mesmo que a loja
  // tenha desligado o fiscal depois: esconder o dado é perdê-lo de vista.
  const fiscalVisible = showFiscal || (product ? FISCAL_FIELDS.some((f) => f !== 'unidade' && Boolean(product[f])) : false)

  /*
   * Rolar até o campo E focar. Só focar bastaria no desktop, mas dentro de um
   * modal com rolagem própria o `focus()` sozinho salta a página de um jeito
   * abrupto; o `scrollIntoView` suave chega no mesmo lugar sem susto.
   */
  function focusField(fieldId: string) {
    const element = document.getElementById(fieldId)
    if (!element) return
    // `scrollIntoView` não existe no jsdom (nem em navegador muito antigo), e
    // o foco é a parte que importa — a rolagem é conforto.
    element.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    element.focus({ preventScroll: true })
  }

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        const result = await onSubmit(values)
        if (result && result.ok === false) {
          // Falhou: o rascunho fica (era apagado mesmo com erro) e cada erro
          // do servidor vai para o seu campo.
          for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
            if (messages[0]) setError(field as keyof ProductFormValues, { type: 'server', message: messages[0] })
          }
          return
        }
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

      {/*
        O resumo existe porque o formulário é longo e vive num modal que rola:
        ao falhar a validação, o `handleSubmit` não chama o `onSubmit` e os
        erros aparecem só ao lado dos campos — que podem estar fora de vista.
        Da perspectiva de quem clicou em "Criar produto", nada aconteceu.
      */}
      {isSubmitted && issues.length > 0 && (
        <div
          role="alert"
          /*
           * Nomeado pelo próprio título: cada campo inválido também emite um
           * `role="alert"` inline, e sem nome não há como distinguir o resumo
           * deles — nem para o leitor de tela, nem para o teste.
           */
          aria-labelledby="product-validation-summary"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <p id="product-validation-summary" className="font-semibold">
            {t('validationSummary')}
          </p>
          <ul className="mt-2 space-y-1">
            {issues.map((issue) => (
              <li key={`${issue.path}|${issue.message}`}>
                {issue.fieldId ? (
                  <button
                    type="button"
                    onClick={() => focusField(issue.fieldId)}
                    className="text-left underline decoration-destructive/40 underline-offset-2 hover:decoration-destructive"
                  >
                    <strong>{issue.label}:</strong> {issue.message}
                  </button>
                ) : (
                  <span>
                    <strong>{issue.label}:</strong> {issue.message}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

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
            <FormField id="stock" label={t('pricing.stock')} required error={errors.stock?.message}>
              <Input type="number" inputMode="numeric" {...register('stock', { valueAsNumber: true })} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <details
        open={advancedOpen || advancedHasError}
        onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
        className="rounded-xl border border-border bg-card px-4 py-3"
      >
        <summary className="cursor-pointer text-sm font-medium text-foreground">
          {t('advanced.title')}
          <span className="ml-2 font-normal text-muted-foreground">{t('advanced.description')}</span>
        </summary>
        <div className="mt-4">
          <FormGrid>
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
          <FormGridItem span={6}>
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
            <FormField id="lowStockThreshold" label={t('pricing.lowStockThreshold')} helper={t('pricing.lowStockHelper')} error={errors.lowStockThreshold?.message}>
              <Input type="number" inputMode="numeric" {...register('lowStockThreshold', { valueAsNumber: true })} />
            </FormField>
          </FormGridItem>
          </FormGrid>
        </div>
      </details>

      {showShipping && (
        <FormSection title={ts('title')} description={ts('description')}>
          <FormGrid>
            {([
              ['weightGrams', 'weight'],
              ['heightCm', 'height'],
              ['widthCm', 'width'],
              ['lengthCm', 'length'],
            ] as const).map(([name, label]) => (
              <FormGridItem key={name} span={3}>
                <FormField id={name} label={ts(label)} error={errors[name]?.message}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    {...register(name, { setValueAs: (value) => (value === '' || value == null ? null : Number(value)) })}
                  />
                </FormField>
              </FormGridItem>
            ))}
          </FormGrid>
        </FormSection>
      )}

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
              <div key={field.fieldKey} className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-start sm:border-0 sm:p-0">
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
                <div className="min-w-0">
                  <FormField
                    id={`variant-label-${index}`}
                    label={t('variants.label', { index: index + 1 })}
                    error={errors.variants?.[index]?.label?.message}
                  >
                    <Input placeholder={t('variants.labelPlaceholder')} {...register(`variants.${index}.label`)} />
                  </FormField>
                </div>
                <div className="min-w-0">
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
                <div className="min-w-0">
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
                  className="justify-self-end sm:mt-6"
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
        <ProductVideosField
          value={videos ?? []}
          onChange={(next) => setValue('videos', next, { shouldValidate: true, shouldDirty: true })}
          error={errors.videos?.message ?? errors.videos?.root?.message}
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

      {fiscalVisible && (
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
      )}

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
