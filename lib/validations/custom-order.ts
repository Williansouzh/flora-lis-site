import { z } from 'zod'
import {
  CUSTOM_ORDER_BUDGET_RANGES,
  CUSTOM_ORDER_COLOR_PALETTES,
  CUSTOM_ORDER_CONTAINERS,
  CUSTOM_ORDER_FLOWER_PREFERENCES,
  CUSTOM_ORDER_OCCASIONS,
  CUSTOM_ORDER_SIZES,
} from '@/types/custom-order'

/** Configurador guiado de pedido personalizado/cesta (público). */
export const customOrderRequestSchema = z.object({
  customerName: z.string().min(2, 'Informe seu nome.').max(80),
  customerPhone: z
    .string()
    .regex(
      /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/,
      'Telefone inválido. Use (11) 99999-9999.',
    ),
  customerEmail: z.string().email('E-mail inválido.').optional().or(z.literal('')),
  occasion: z.enum(CUSTOM_ORDER_OCCASIONS).optional().or(z.literal('')),
  containerType: z.enum(CUSTOM_ORDER_CONTAINERS, {
    message: 'Escolha um recipiente.',
  }),
  size: z.enum(CUSTOM_ORDER_SIZES, { message: 'Escolha um tamanho.' }),
  colorPalette: z.array(z.enum(CUSTOM_ORDER_COLOR_PALETTES)).optional(),
  flowerPreferences: z.array(z.enum(CUSTOM_ORDER_FLOWER_PREFERENCES)).optional(),
  ribbon: z.string().max(80).optional().or(z.literal('')),
  cardMessage: z.string().max(300).optional().or(z.literal('')),
  budgetRange: z.enum(CUSTOM_ORDER_BUDGET_RANGES).optional().or(z.literal('')),
  desiredDate: z.string().optional().or(z.literal('')),
  notes: z.string().max(500).optional().or(z.literal('')),
})

export type CustomOrderRequestValues = z.infer<typeof customOrderRequestSchema>
