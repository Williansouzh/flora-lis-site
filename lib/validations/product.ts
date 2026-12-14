import { z } from 'zod'
import { ENTITY_ID_PATTERN } from '@/lib/entity-id'
import { PRODUCT_CATEGORIES } from '@/types/product'

/** Peso/medida da embalagem: inteiro positivo, ou `null` para limpar (vale a embalagem padrão da loja). */
const packageValue = (message: string) =>
  z.number().int(message).positive(message).nullable().optional()

/**
 * Fonte única de verdade para validação de produtos.
 * Usado tanto no client (React Hook Form) quanto no servidor (Route Handlers).
 */
export const productSchema = z.object({
  sku: z
    .string()
    .max(40, 'O SKU deve ter no máximo 40 caracteres.')
    .regex(/^[A-Za-z0-9._-]*$/, 'Use apenas letras, números, ponto, hífen e underline.')
    .optional(),
  barcode: z.string().regex(/^\d{8,14}$/, 'Use de 8 a 14 dígitos.').optional().or(z.literal('')),
  name: z
    .string()
    .min(2, 'Informe o nome do produto.')
    .max(120, 'O nome deve ter no máximo 120 caracteres.'),
  slug: z
    .string()
    .regex(/^[a-z0-9-]*$/, 'Slug inválido.')
    .optional()
    .or(z.literal('')),
  shortDescription: z
    .string()
    .min(10, 'Escreva um resumo de ao menos 10 caracteres.')
    .max(200, 'O resumo deve ter no máximo 200 caracteres.'),
  description: z.string().min(10, 'Descreva o produto com ao menos 10 caracteres.'),
  category: z.enum(PRODUCT_CATEGORIES),
  categoryIds: z
    .array(z.string().regex(ENTITY_ID_PATTERN, 'Categoria adicional inválida.'))
    .max(8, 'No máximo 8 categorias adicionais.')
    .optional(),
  price: z
    .number({ message: 'Informe o preço.' })
    .int('O preço deve estar em centavos.')
    .positive('O preço deve ser maior que zero.'),
  discountPrice: z
    .number()
    .int('O preço promocional deve estar em centavos, sem decimais.')
    .positive('O preço promocional deve ser maior que zero.')
    .nullable()
    .optional(),
  cost: z
    .number()
    .int('O custo deve estar em centavos, sem decimais.')
    .min(0, 'O custo não pode ser negativo.')
    .nullable()
    .optional(),
  images: z
    .array(z.string().min(1, 'URL da imagem inválida.'))
    .min(1, 'Adicione ao menos uma imagem.'),
  videos: z
    .array(
      z.object({
        url: z.string().min(1, 'URL do vídeo inválida.'),
        posterUrl: z.string().min(1, 'URL da capa do vídeo inválida.'),
        durationSec: z
          .number()
          .min(0.5, 'O vídeo é curto demais.')
          .max(30, 'O vídeo pode ter no máximo 30 segundos.'),
      }),
    )
    .max(3, 'Cada produto aceita até 3 vídeos.')
    .optional(),
  stock: z
    .number()
    .int('O estoque deve ser um número inteiro.')
    .min(0, 'O estoque não pode ser negativo.'),
  lowStockThreshold: z
    .number()
    .int('O limite de estoque baixo deve ser um número inteiro.')
    .min(0, 'O limite não pode ser negativo.')
    .optional(),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  variants: z
    .array(
      z.object({
        id: z.string().regex(/^var_[a-f0-9]{24}$/, 'ID de variação inválido.').optional(),
        sku: z
          .string()
          .max(40, 'O SKU da variação deve ter no máximo 40 caracteres.')
          .regex(/^[A-Za-z0-9._-]*$/, 'Use apenas letras, números, ponto, hífen e underline.')
          .optional(),
        label: z
          .string()
          .min(1, 'Informe o nome da variação.')
          .max(40, 'O nome da variação deve ter no máximo 40 caracteres.'),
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
  weightGrams: packageValue('O peso deve ser um número inteiro de gramas maior que zero.'),
  heightCm: packageValue('A altura deve ser um número inteiro de centímetros maior que zero.'),
  widthCm: packageValue('A largura deve ser um número inteiro de centímetros maior que zero.'),
  lengthCm: packageValue('O comprimento deve ser um número inteiro de centímetros maior que zero.'),
  ncm: z.string().regex(/^\d{8}$/, 'NCM deve ter 8 dígitos.').optional().or(z.literal('')),
  cest: z.string().regex(/^\d{7}$/, 'CEST deve ter 7 dígitos.').optional().or(z.literal('')),
  origem: z.string().regex(/^[0-8]$/, 'Origem inválida.').optional().or(z.literal('')),
  cfop: z.string().regex(/^\d{4}$/, 'CFOP deve ter 4 dígitos.').optional().or(z.literal('')),
  csosn: z.string().regex(/^\d{3}$/, 'CSOSN deve ter 3 dígitos.').optional().or(z.literal('')),
  cst: z.string().regex(/^\d{2,3}$/, 'CST inválido.').optional().or(z.literal('')),
  unidade: z
    .string()
    .max(6, 'A unidade deve ter no máximo 6 caracteres (UN, CX, KG…).')
    .optional()
    .or(z.literal('')),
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
