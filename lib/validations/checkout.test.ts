import { describe, expect, it } from 'vitest'
import {
  checkoutSchema,
  checkoutSchemaFor,
  createOrderSchema,
  orderItemSchema,
} from './checkout'
import { mergeOrderFields } from '@/types/order-fields'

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

describe('campos extras da loja', () => {
  const entrega = { ...base, deliveryMethod: 'entrega' as const, address: validAddress }

  it('sem configuração, o formulário continua o de sempre', () => {
    expect(checkoutSchema.safeParse(entrega).success).toBe(true)
  })

  it('exige o campo que a loja marcou como obrigatório', () => {
    const schema = checkoutSchemaFor(
      mergeOrderFields([{ key: 'deceased', enabled: true, required: true }]),
    )
    const semDados = schema.safeParse(entrega)
    expect(semDados.success).toBe(false)
    expect(
      semDados.success ? [] : semDados.error.issues.map((i) => i.path.join('.')),
    ).toContain('extraFields.deceased_name')

    const comDados = schema.safeParse({
      ...entrega,
      extraFields: { deceased_name: 'José da Silva' },
    })
    expect(comDados.success).toBe(true)
  })

  it('grupo ligado mas opcional não trava o checkout', () => {
    const schema = checkoutSchemaFor(
      mergeOrderFields([{ key: 'company', enabled: true, required: false }]),
    )
    expect(schema.safeParse(entrega).success).toBe(true)
  })
})

describe('documento de quem compra (nota fiscal)', () => {
  const entrega = { ...base, deliveryMethod: 'entrega' as const, address: validAddress }

  it('só é exigido na entrega de loja que emite nota', () => {
    const schema = checkoutSchemaFor(undefined, true)
    const semDocumento = schema.safeParse(entrega)
    expect(semDocumento.success ? [] : semDocumento.error.issues.map((i) => i.path.join('.'))).toEqual(['buyerDocument'])
    expect(schema.safeParse({ ...entrega, buyerDocument: '529.982.247-25' }).success).toBe(true)
    expect(schema.safeParse({ ...entrega, buyerDocument: '11.222.333/0001-81' }).success).toBe(true)
    for (const invalido of ['111.111.111-11', '529.982.247-24', '529.982.247-15', '11.222.333/0001-82', '11.222.333/0001-71', '123']) {
      expect(schema.safeParse({ ...entrega, buyerDocument: invalido }).success, invalido).toBe(false)
    }
    expect(schema.safeParse({ ...base, deliveryMethod: 'retirada', pickupPointId: 'p1' }).success).toBe(true)
    expect(checkoutSchema.safeParse(entrega).success).toBe(true)
  })
})

describe('checkoutSchema — frete nacional', () => {
  const delivery = { ...base, deliveryMethod: 'entrega' as const, address: validAddress }

  it('entrega local (sem opção escolhida) não pede documento', () => {
    expect(checkoutSchema.safeParse({ ...delivery, shipping: { serviceId: '', document: '' } }).success).toBe(true)
    expect(checkoutSchema.safeParse(delivery).success).toBe(true)
  })

  it('transportadora exige CPF ou CNPJ de quem recebe', () => {
    const missing = checkoutSchema.safeParse({ ...delivery, shipping: { serviceId: '1', document: '123' } })
    expect(missing.success).toBe(false)
    if (!missing.success) {
      expect(missing.error.issues.map((issue) => issue.path.join('.'))).toContain('shipping.document')
    }
    expect(checkoutSchema.safeParse({ ...delivery, shipping: { serviceId: '1', document: '529.982.247-25' } }).success).toBe(true)
    expect(checkoutSchema.safeParse({ ...delivery, shipping: { serviceId: '1', document: '11.222.333/0001-81' } }).success).toBe(true)
  })

  it('frete a combinar não pede documento', () => {
    expect(checkoutSchema.safeParse({ ...delivery, shipping: { serviceId: 'fallback', document: '' } }).success).toBe(true)
  })

  it('retirada ignora o frete nacional', () => {
    expect(
      checkoutSchema.safeParse({ ...base, deliveryMethod: 'retirada', pickupPointId: 'p1', shipping: { serviceId: '1', document: '' } }).success,
    ).toBe(true)
  })
})

