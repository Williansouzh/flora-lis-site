import { z } from 'zod'
import { PRODUCT_CATEGORIES } from '@/types/product'

/**
 * Fonte única de verdade para validação de produtos.
 * Usado tanto no client (React Hook Form) quanto no servidor (Route Handlers).
 */
export const productSchema = z.object({
  sku: z.string().max(40).regex(/^[A-Za-z0-9._-]*$/, 'SKU inválido.').optional(),
  barcode: z.string().regex(/^\d{8,14}$/, 'Use de 8 a 14 dígitos.').optional().or(z.literal('')),
  name: z.string().min(2, 'Informe o nome do produto.').max(120),
  slug: z
    .string()
    .regex(/^[a-z0-9-]*$/, 'Slug inválido.')
    .optional()
    .or(z.literal('')),
  shortDescription: z
    .string()
    .min(10, 'Escreva um resumo de ao menos 10 caracteres.')
    .max(200),
  description: z.string().min(10, 'Descreva o produto com ao menos 10 caracteres.'),
  category: z.enum(PRODUCT_CATEGORIES),
  categoryIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(8).optional(),
  price: z
    .number({ message: 'Informe o preço.' })
    .int('O preço deve estar em centavos.')
    .positive('O preço deve ser maior que zero.'),
  discountPrice: z
    .number()
    .int()
    .positive()
    .nullable()
    .optional(),
  cost: z
    .number()
    .int()
    .min(0, 'O custo não pode ser negativo.')
    .nullable()
    .optional(),
  images: z
    .array(z.string().min(1, 'URL da imagem inválida.'))
    .min(1, 'Adicione ao menos uma imagem.'),
  stock: z.number().int().min(0, 'O estoque não pode ser negativo.'),
  lowStockThreshold: z
    .number()
    .int()
    .min(0, 'O limite não pode ser negativo.')
    .optional(),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  variants: z
    .array(
      z.object({
        id: z.string().regex(/^var_[a-f0-9]{24}$/, 'ID de variação inválido.').optional(),
        sku: z.string().max(40).regex(/^[A-Za-z0-9._-]*$/, 'SKU inválido.').optional(),
        label: z.string().min(1, 'Informe o nome da variação.').max(40),
        price: z
          .number({ message: 'Informe o preço da variação.' })
          .int('O preço deve estar em centavos.')
          .positive('O preço deve ser maior que zero.'),
        isActive: z.boolean().optional(),
        inventoryPolicy: z.literal('shared_product').optional(),
      }),
    )
    .max(12, 'Máximo de 12 variações.')
    .optional(),
  ncm: z.string().regex(/^\d{8}$/, 'NCM deve ter 8 dígitos.').optional().or(z.literal('')),
  cest: z.string().regex(/^\d{7}$/, 'CEST deve ter 7 dígitos.').optional().or(z.literal('')),
  origem: z.string().regex(/^[0-8]$/, 'Origem inválida.').optional().or(z.literal('')),
  cfop: z.string().regex(/^\d{4}$/, 'CFOP deve ter 4 dígitos.').optional().or(z.literal('')),
  csosn: z.string().regex(/^\d{3}$/, 'CSOSN deve ter 3 dígitos.').optional().or(z.literal('')),
  cst: z.string().regex(/^\d{2,3}$/, 'CST inválido.').optional().or(z.literal('')),
  unidade: z.string().max(6).optional().or(z.literal('')),
}).refine(
  (data) => data.discountPrice == null || data.discountPrice < data.price,
  {
    message: 'O preço promocional deve ser menor que o preço original.',
    path: ['discountPrice'],
  },
).refine(
  (data) => {
    const labels = (data.variants ?? []).map((v) => v.label.trim().toLowerCase())
    return new Set(labels).size === labels.length
  },
  {
    message: 'As variações não podem ter nomes repetidos.',
    path: ['variants'],
  },
).refine(
  (data) => {
    const skus = (data.variants ?? [])
      .map((variant) => variant.sku?.trim().toUpperCase())
      .filter((sku): sku is string => Boolean(sku))
    return new Set(skus).size === skus.length
  },
  {
    message: 'As variações não podem ter SKUs repetidos.',
    path: ['variants'],
  },
)

export type ProductFormValues = z.infer<typeof productSchema>
