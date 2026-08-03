type JsonObject = Record<string, unknown>;

export interface TestDataFactoryOptions {
  seed?: number;
  now?: Date;
}

/**
 * Builders determinísticos para testes C0. IDs, códigos e datas dependem
 * somente de seed/clock; cada teste pode reproduzir exatamente o estado que
 * originou uma falha sem mockar regras internas.
 */
export function createTestDataFactory({
  seed = 1,
  now = new Date('2026-08-01T12:00:00.000Z'),
}: TestDataFactoryOptions = {}) {
  let sequence = seed;
  const next = () => sequence++;
  const objectId = () => next().toString(16).padStart(24, '0');
  const unique = (prefix: string) => `${prefix}-${next().toString().padStart(4, '0')}`;

  return {
    objectId,
    tenant(overrides: JsonObject = {}) {
      const suffix = next();
      return {
        _id: objectId(),
        slug: `tenant-${suffix}`,
        name: `Tenant ${suffix}`,
        plan: 'pro',
        status: 'active',
        ...overrides,
      };
    },
    adminUser(overrides: JsonObject = {}) {
      const suffix = next();
      return {
        _id: objectId(),
        name: `Admin ${suffix}`,
        email: `admin-${suffix}@example.test`,
        role: 'master',
        sessionVersion: 0,
        ...overrides,
      };
    },
    product(overrides: JsonObject = {}) {
      const suffix = next();
      return {
        name: `Produto ${suffix}`,
        shortDescription: 'Produto determinístico para teste C0.',
        description: 'Produto criado por factory compartilhada.',
        category: 'presentes',
        price: 5000,
        images: ['/img.png'],
        stock: 1,
        isActive: true,
        isFeatured: false,
        ...overrides,
      };
    },
    stockLot(overrides: JsonObject = {}) {
      return {
        _id: objectId(),
        productId: objectId(),
        quantity: 10,
        remainingQuantity: 10,
        unitCost: 2000,
        expiresAt: new Date(now.getTime() + 7 * 86_400_000),
        receivedAt: new Date(now),
        ...overrides,
      };
    },
    order(overrides: JsonObject = {}) {
      const productId = objectId();
      return {
        customerName: 'Cliente Determinístico',
        customerPhone: '(11) 99999-0000',
        address: {
          recipientName: 'Cliente Determinístico',
          street: 'Rua Atômica',
          number: '1',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01000-000',
        },
        items: [{ productId, quantity: 1 }],
        ...overrides,
      };
    },
    payment(overrides: JsonObject = {}) {
      return {
        id: unique('payment'),
        status: 'approved',
        orderId: unique('order-token'),
        transactionAmount: 5000,
        ...overrides,
      };
    },
    webhookEvent(overrides: JsonObject = {}) {
      return {
        _id: objectId(),
        providerPaymentId: unique('payment'),
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(now),
        lastReceivedAt: new Date(now),
        ...overrides,
      };
    },
  };
}
