import { z } from 'zod'
import { PRODUCT_CATEGORIES } from '@/types/product'

/**
 * Fonte única de verdade para validação de produtos.
 * Usado tanto no client (React Hook Form) quanto no servidor (Route Handlers).
 */
export const productSchema = z.object({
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
        label: z.string().min(1, 'Informe o nome da variação.').max(40),
        price: z
          .number({ message: 'Informe o preço da variação.' })
          .int('O preço deve estar em centavos.')
          .positive('O preço deve ser maior que zero.'),
      }),
    )
    .max(12, 'Máximo de 12 variações.')
    .optional(),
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
)

export type ProductFormValues = z.infer<typeof productSchema>
