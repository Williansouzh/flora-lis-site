import { describe, expect, it } from 'vitest'
import { checkoutSchema, createOrderSchema, orderItemSchema } from './checkout'

const validAddress = {
  recipientName: 'Ana Silva',
  street: 'Rua das Flores',
  number: '10',
  complement: '',
  neighborhood: 'Centro',
  city: 'Fortaleza',
  state: 'CE' as const,
  zipCode: '60000-000',
  deliveryNotes: '',
}

const base = {
  customerName: 'Ana Silva',
  customerPhone: '(85) 99999-9999',
  customerEmail: 'ana@example.com',
  deliveryDate: '2026-08-02',
  deliveryTimeWindow: null,
  couponCode: '',
}

describe('checkoutSchema', () => {
  it('aceita entrega com endereço completo', () => {
    expect(checkoutSchema.safeParse({
      ...base,
      deliveryMethod: 'entrega',
      address: validAddress,
    }).success).toBe(true)
  })

  it('projeta erros do endereço incompleto nos campos do formulário', () => {
    const parsed = checkoutSchema.safeParse({
      ...base,
      deliveryMethod: 'entrega',
      address: { zipCode: '123' },
    })
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.path.join('.'))).toEqual(
        expect.arrayContaining(['address.recipientName', 'address.zipCode']),
      )
    }
  })

  it('exige ponto para retirada e mensagem quando o cartão está ativo', () => {
    const parsed = checkoutSchema.safeParse({
      ...base,
      deliveryMethod: 'retirada',
      pickupPointId: '',
      giftCardEnabled: true,
      giftCard: { message: '   ' },
    })
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.path.join('.'))).toEqual(
        expect.arrayContaining(['pickupPointId', 'giftCard.message']),
      )
    }
  })

  it('aceita retirada com ponto e cartão sem mensagem quando desativado', () => {
    expect(checkoutSchema.safeParse({
      ...base,
      deliveryMethod: 'retirada',
      pickupPointId: '507f1f77bcf86cd799439011',
      giftCardEnabled: false,
    }).success).toBe(true)
  })
})

describe('createOrderSchema', () => {
  it('recusa carrinho vazio e aceita item com valores inteiros positivos', () => {
    const empty = createOrderSchema.safeParse({
      ...base,
      deliveryMethod: 'entrega',
      address: validAddress,
      items: [],
    })
    expect(empty.success).toBe(false)
    expect(orderItemSchema.safeParse({
      productId: 'p1', name: 'Rosas', unitPrice: 5000, quantity: 2,
    }).success).toBe(true)
  })

  it('recusa preço fracionário, quantidade negativa e idempotency key inválida', () => {
    const parsed = createOrderSchema.safeParse({
      ...base,
      deliveryMethod: 'entrega',
      address: validAddress,
      idempotencyKey: 'previsivel',
      items: [{ productId: 'p1', name: 'Rosas', unitPrice: 10.5, quantity: -1 }],
    })
    expect(parsed.success).toBe(false)
  })
})
