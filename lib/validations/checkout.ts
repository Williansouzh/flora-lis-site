import { z } from 'zod'
import { BRAZILIAN_STATES } from '@/lib/constants'
import { isValidTaxDocument } from '@/lib/validations/tax-document'
import { DELIVERY_METHODS, DELIVERY_TIME_WINDOWS } from '@/types/order'
import {
  missingRequiredOrderFields,
  type OrderFieldConfig,
} from '@/types/order-fields'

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
  /** Modelo escolhido; a API confere se existe e está ligado. */
  templateId: z.string().regex(/^[a-z0-9-]{1,40}$/).optional().or(z.literal('')),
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
  /**
   * Frete nacional escolhido (Melhor Envio). `serviceId` vazio = entrega local da loja;
   * `fallback` = frete a combinar. A API recota no servidor, então o preço nunca vem do navegador.
   */
  shipping: z
    .object({
      serviceId: z.string().max(40).optional().or(z.literal('')),
      document: z.string().max(20).optional().or(z.literal('')),
    })
    .optional(),
  /** CPF/CNPJ de quem COMPRA, para a nota fiscal. A API confere os dígitos verificadores. */
  buyerDocument: z.string().max(20).optional().or(z.literal('')),
  pickupPointId: z.string().max(24).optional().or(z.literal('')),
  giftCardEnabled: z.boolean().optional(),
  giftCard: giftCardSchema.optional(),
  couponCode: z.string().max(40).optional().or(z.literal('')),
  /** Cashback que o cliente quer usar, em centavos. A API revalida. */
  useCashback: z.number().int().min(0).optional(),
  /**
   * Campos extras ligados pela loja, como mapa plano `grupo_campo → valor`.
   * O schema aceita qualquer chave; quem separa o joio é o `freezeOrderFields`
   * no servidor, que só copia para o pedido os campos de grupos LIGADOS. Sem
   * isso, um payload forjado inventaria campos no pedido.
   */
  extraFields: z.record(z.string(), z.string().max(500)).optional(),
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

    // Transportadora (não o "a combinar") exige CPF/CNPJ de quem recebe na etiqueta.
    const serviceId = data.shipping?.serviceId
    if (serviceId && serviceId !== 'fallback') {
      const digits = (data.shipping?.document ?? '').replace(/\D/g, '')
      if (digits.length !== 11 && digits.length !== 14) {
        ctx.addIssue({
          code: 'custom',
          path: ['shipping', 'document'],
          message: 'Informe o CPF (11 dígitos) ou o CNPJ (14 dígitos) de quem recebe.',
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

/**
 * Exige os campos extras que a loja marcou como obrigatórios.
 *
 * É uma FÁBRICA porque a lista depende da configuração da loja, que só existe
 * em tempo de execução: um schema estático não teria como saber que esta loja
 * exige o nome do falecido e a vizinha, não.
 */
function refineOrderFields(configs?: OrderFieldConfig[]) {
  return (
    data: z.infer<typeof baseSchema>,
    ctx: z.RefinementCtx,
  ): void => {
    for (const field of missingRequiredOrderFields(configs, data.extraFields)) {
      ctx.addIssue({
        code: 'custom',
        path: ['extraFields', field.name],
        message: `Informe: ${field.label}.`,
      })
    }
  }
}

/** Exige o CPF/CNPJ do comprador na entrega, quando a loja emite nota (`buyerDocumentRequired`). */
function refineBuyerDocument(
  data: z.infer<typeof baseSchema>,
  ctx: z.RefinementCtx,
  required: boolean,
): void {
  if (!required || data.deliveryMethod !== 'entrega') return
  if (!isValidTaxDocument(data.buyerDocument)) {
    ctx.addIssue({
      code: 'custom',
      path: ['buyerDocument'],
      message: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.',
    })
  }
}

export function checkoutSchemaFor(configs?: OrderFieldConfig[], buyerDocumentRequired = false) {
  return baseSchema.superRefine((data, ctx) => {
    refineCheckout(data, ctx)
    refineBuyerDocument(data, ctx, buyerDocumentRequired)
    refineOrderFields(configs)(data, ctx)
  })
}

/** Sem configuração: nenhum campo extra é exigido (o padrão histórico). */
export const checkoutSchema = checkoutSchemaFor()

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

const createOrderBase = baseSchema.extend({
  idempotencyKey: z.string().uuid().optional(),
  items: z.array(orderItemSchema).min(1, 'O carrinho está vazio.').max(50),
})

/** Versão de servidor: repete a exigência dos campos obrigatórios da loja. */
export function createOrderSchemaFor(configs?: OrderFieldConfig[]) {
  return createOrderBase.superRefine((data, ctx) => {
    refineCheckout(data, ctx)
    refineOrderFields(configs)(data, ctx)
  })
}

export const createOrderSchema = createOrderSchemaFor()

export type CreateOrderPayload = z.infer<typeof createOrderSchema>
