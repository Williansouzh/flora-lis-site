import { z } from 'zod'
import { BRAZILIAN_STATES } from '@/lib/constants'
import { DELIVERY_METHODS, DELIVERY_TIME_WINDOWS } from '@/types/order'

export const addressSchema = z.object({
  recipientName: z.string().min(2, 'Informe o nome de quem vai receber.').max(120),
  street: z.string().min(2, 'Informe a rua.').max(160),
  number: z.string().min(1, 'Informe o número.').max(20),
  complement: z.string().max(120).optional().or(z.literal('')),
  neighborhood: z.string().min(2, 'Informe o bairro.').max(100),
  city: z.string().min(2, 'Informe a cidade.').max(100),
  state: z.enum(BRAZILIAN_STATES, { message: 'Selecione o estado.' }),
  zipCode: z
    .string()
    .regex(/^\d{5}-?\d{3}$/, 'CEP inválido. Use o formato 00000-000.'),
  deliveryNotes: z.string().max(500).optional().or(z.literal('')),
})

export const giftCardSchema = z.object({
  message: z.string().max(300, 'Mensagem muito longa.').optional().or(z.literal('')),
  from: z.string().max(60).optional().or(z.literal('')),
  to: z.string().max(60).optional().or(z.literal('')),
})

const baseSchema = z.object({
  customerName: z.string().min(2, 'Informe seu nome completo.').max(120),
  customerPhone: z
    .string()
    .regex(
      /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/,
      'Telefone inválido. Use (11) 99999-9999.',
    ),
  customerEmail: z.string().email('E-mail inválido.').optional().or(z.literal('')),
  deliveryDate: z.string().max(10).optional().or(z.literal('')),
  deliveryTimeWindow: z.enum(DELIVERY_TIME_WINDOWS).optional().nullable(),
  deliveryMethod: z.enum(DELIVERY_METHODS),
  address: addressSchema.partial().optional(),
  pickupPointId: z.string().max(24).optional().or(z.literal('')),
  giftCardEnabled: z.boolean().optional(),
  giftCard: giftCardSchema.optional(),
  couponCode: z.string().max(40).optional().or(z.literal('')),
})

/** Valida endereço/ponto conforme a forma de entrega e a mensagem do cartão. */
function refineCheckout(
  data: z.infer<typeof baseSchema>,
  ctx: z.RefinementCtx,
): void {
  if (data.deliveryMethod === 'entrega') {
    const parsed = addressSchema.safeParse(data.address ?? {})
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: 'custom',
          path: ['address', ...issue.path],
          message: issue.message,
        })
      }
    }
  } else if (!data.pickupPointId) {
    ctx.addIssue({
      code: 'custom',
      path: ['pickupPointId'],
      message: 'Selecione o ponto de retirada.',
    })
  }

  if (data.giftCardEnabled && !data.giftCard?.message?.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['giftCard', 'message'],
      message: 'Escreva a mensagem do cartão.',
    })
  }
}

export const checkoutSchema = baseSchema.superRefine(refineCheckout)

export type CheckoutFormValues = z.infer<typeof checkoutSchema>
export type AddressFormValues = z.infer<typeof addressSchema>

/** Itens enviados junto ao checkout (validados também no servidor). */
export const orderItemSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  variantLabel: z.string().max(40).nullable().optional(),
  unitPrice: z.number().int().positive(),
  quantity: z.number().int().positive(),
})

export const createOrderSchema = baseSchema
  .extend({
    idempotencyKey: z.string().uuid().optional(),
    items: z.array(orderItemSchema).min(1, 'O carrinho está vazio.').max(50),
  })
  .superRefine(refineCheckout)

export type CreateOrderPayload = z.infer<typeof createOrderSchema>
