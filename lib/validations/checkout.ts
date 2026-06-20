import { z } from 'zod'
import { BRAZILIAN_STATES } from '@/lib/constants'

export const addressSchema = z.object({
  recipientName: z.string().min(2, 'Informe o nome de quem vai receber.'),
  street: z.string().min(2, 'Informe a rua.'),
  number: z.string().min(1, 'Informe o número.'),
  complement: z.string().optional().or(z.literal('')),
  neighborhood: z.string().min(2, 'Informe o bairro.'),
  city: z.string().min(2, 'Informe a cidade.'),
  state: z.enum(BRAZILIAN_STATES, { message: 'Selecione o estado.' }),
  zipCode: z
    .string()
    .regex(/^\d{5}-?\d{3}$/, 'CEP inválido. Use o formato 00000-000.'),
  deliveryNotes: z.string().optional().or(z.literal('')),
})

export const checkoutSchema = z.object({
  customerName: z.string().min(2, 'Informe seu nome completo.'),
  customerPhone: z
    .string()
    .regex(
      /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/,
      'Telefone inválido. Use (11) 99999-9999.',
    ),
  deliveryDate: z.string().optional().or(z.literal('')),
  address: addressSchema,
})

export type CheckoutFormValues = z.infer<typeof checkoutSchema>
export type AddressFormValues = z.infer<typeof addressSchema>

/** Itens enviados junto ao checkout (validados também no servidor). */
export const orderItemSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  unitPrice: z.number().int().positive(),
  quantity: z.number().int().positive(),
})

export const createOrderSchema = checkoutSchema.extend({
  items: z.array(orderItemSchema).min(1, 'O carrinho está vazio.'),
})

export type CreateOrderPayload = z.infer<typeof createOrderSchema>
