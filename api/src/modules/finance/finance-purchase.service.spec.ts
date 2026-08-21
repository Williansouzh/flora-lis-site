import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FinancePurchaseService } from './finance-purchase.service';

/** Id real: o serviço deriva o recebido consultando as conferências por id. */
const PURCHASE_ID = new Types.ObjectId();

const exec = (value: unknown) => ({ exec: jest.fn().mockResolvedValue(value) });
const dto = {
  supplierId: 's1',
  items: [{ productId: 'p1', quantity: 2, unitCost: 500 }],
  freightAmount: 100,
  discountAmount: 100,
  paymentPlan: [{ dueDate: '2026-09-01T00:00:00.000Z', amount: 1000 }],
};

function setup(existingReceipts: unknown[] = []) {
  const suppliers = { findById: jest.fn() };
  const categories = { findOne: jest.fn() };
  const entries = { findOneAndUpdate: jest.fn() };
  const purchases = { create: jest.fn(), findById: jest.fn() };
  const products = { find: jest.fn() };
  const stock = {
    restock: jest.fn().mockResolvedValue({ movement: { _id: 'movement-1' } }),
  };
  const stored: Record<string, unknown>[] = [...(existingReceipts as Record<string, unknown>[])];
  const receipts = {
    findOne: jest.fn().mockImplementation((filter: { idempotencyKey: string }) =>
      exec(stored.find((item) => item.idempotencyKey === filter.idempotencyKey) ?? null),
    ),
    create: jest.fn().mockImplementation((data: Record<string, unknown>) => {
      const created = { _id: `receipt-${stored.length + 1}`, ...data };
      stored.push(created);
      return Promise.resolve(created);
    }),
    updateOne: jest.fn().mockReturnValue(exec({ modifiedCount: 1 })),
    find: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      exec: jest.fn().mockImplementation(() => Promise.resolve(stored)),
    }),
  };
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) };
  return {
    service: new FinancePurchaseService(suppliers as never, categories as never, entries as never,
      purchases as never, products as never, receipts as never, stock as never, outbox as never),
    suppliers, categories, entries, purchases, products, stock, receipts, outbox, stored,
  };
}

describe('FinancePurchaseService', () => {
  it('rejects inactive suppliers and products absent from the authoritative catalog', async () => {
    const { service, suppliers, products } = setup();
    suppliers.findById.mockReturnValue(exec({ active: false }));
    await expect(service.create(dto, 'Ana')).rejects.toBeInstanceOf(BadRequestException);
    suppliers.findById.mockReturnValue(exec({ _id: 's1', name: 'Fornecedor', active: true }));
    products.find.mockReturnValue(exec([]));
    await expect(service.create(dto, 'Ana')).rejects.toThrow('Produto inválido: p1');
  });

  it('validates installment total and creates a normalized draft purchase', async () => {
    const { service, suppliers, products, purchases } = setup();
    suppliers.findById.mockReturnValue(exec({ _id: 's1', name: 'Fornecedor', active: true }));
    products.find.mockReturnValue(exec([{ _id: 'p1', id: 'p1', name: 'Rosas' }]));
    await expect(service.create({ ...dto, paymentPlan: [{ ...dto.paymentPlan[0], amount: 999 }] }, 'Ana'))
      .rejects.toThrow('As parcelas devem somar o total da compra.');
    purchases.create.mockResolvedValue({ id: 'purchase-1' });
    await expect(service.create(dto, 'Ana')).resolves.toEqual({ id: 'purchase-1' });
    expect(purchases.create).toHaveBeenCalledWith(expect.objectContaining({ total: 1000, status: 'draft', createdBy: 'Ana' }));
  });

  it('rejects ordering a missing or non-draft purchase', async () => {
    const { service, purchases } = setup();
    purchases.findById.mockReturnValue(exec(null));
    await expect(service.order('p1')).rejects.toThrow('Compra não está em rascunho.');
    purchases.findById.mockReturnValue(exec({ status: 'ordered' }));
    await expect(service.order('p1')).rejects.toThrow('Compra não está em rascunho.');
  });

  it('creates idempotent payable installments and advances purchase state', async () => {
    const { service, purchases, categories, entries } = setup();
    const purchase = { id: 'p1', number: 'CP-1', status: 'draft', supplierId: 's1', supplierName: 'Fornecedor',
      paymentPlan: [{ installment: 1, dueDate: new Date(), amount: 500 }, { installment: 2, dueDate: new Date(), amount: 500 }],
      payableEntryIds: [] as string[],
      save: jest.fn().mockResolvedValue({ status: 'ordered' }) };
    purchases.findById.mockReturnValue(exec(purchase));
    categories.findOne.mockReturnValue(exec({ _id: 'cat' }));
    entries.findOneAndUpdate.mockReturnValueOnce(exec({ _id: 'e1' })).mockReturnValueOnce(exec({ _id: 'e2' }));
    await expect(service.order('p1')).resolves.toEqual({ status: 'ordered' });
    expect(entries.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(purchase.payableEntryIds).toEqual(['e1', 'e2']);
  });

  it('rejects invalid receive state and quantities before touching stock', async () => {
    const { service, purchases, stock } = setup();
    purchases.findById.mockReturnValueOnce(exec({ status: 'draft' })).mockReturnValueOnce(exec({
      status: 'ordered', items: [{ productId: 'p1', orderedQuantity: 2, receivedQuantity: 2 }],
    }));
    await expect(service.receive('p1', { items: [], idempotencyKey: 'receipt-a' }, 'Ana'))
      .rejects.toThrow('Compra não pode ser recebida.');
    await expect(service.receive('p1', {
      items: [{ productId: 'p1', quantity: 1 }], idempotencyKey: 'receipt-a',
    }, 'Ana')).rejects.toThrow('Quantidade recebida excede a compra.');
    expect(stock.restock).not.toHaveBeenCalled();
  });

  it('restocks with frozen cost and tracks partial then complete receipt', async () => {
    const { service, purchases, stock, outbox } = setup();
    const item = {
      productId: 'p1', productName: 'Rosas', orderedQuantity: 2, receivedQuantity: 0,
      unitCost: 500, expiresAt: new Date('2026-10-01'),
    };
    const purchase = {
      _id: PURCHASE_ID, number: 'CP-1', status: 'ordered', supplierId: 's1', total: 1000,
      items: [item],
      save: jest.fn().mockImplementation(async function () {
        return { _id: PURCHASE_ID, number: 'CP-1', status: purchase.status, supplierId: 's1', total: 1000, items: purchase.items };
      }),
    };
    purchases.findById.mockReturnValue(exec(purchase));

    const partial = await service.receive('p1', {
      items: [{ productId: 'p1', quantity: 1 }], idempotencyKey: 'receipt-1',
    }, 'Ana');
    expect(partial.status).toBe('partially_received');

    const complete = await service.receive('p1', {
      items: [{ productId: 'p1', quantity: 1, expiresAt: '2026-11-01' }],
      idempotencyKey: 'receipt-2',
    }, 'Ana');
    expect(complete.status).toBe('received');

    expect(stock.restock).toHaveBeenNthCalledWith(1, 'p1', 1, 'Recebimento CP-1', 'Ana',
      { cost: 500, expiresAt: new Date('2026-10-01').toISOString() });
    const types = outbox.enqueue.mock.calls.map((call) => call[0].type);
    expect(types).toEqual(
      expect.arrayContaining(['goods.received', 'purchase-order.received']),
    );
  });

  it('reenviar a mesma conferência não dá entrada de novo', async () => {
    const { service, purchases, stock, receipts } = setup();
    const item = {
      productId: 'p1', productName: 'Rosas', orderedQuantity: 4, receivedQuantity: 0,
      unitCost: 500, expiresAt: null,
    };
    const purchase = {
      _id: PURCHASE_ID, number: 'CP-1', status: 'ordered', supplierId: 's1', total: 2000,
      items: [item],
      save: jest.fn().mockImplementation(async function () {
        return { _id: PURCHASE_ID, number: 'CP-1', status: purchase.status, supplierId: 's1', total: 2000, items: purchase.items };
      }),
    };
    purchases.findById.mockReturnValue(exec(purchase));

    await service.receive('p1', {
      items: [{ productId: 'p1', quantity: 2 }], idempotencyKey: 'receipt-1',
    }, 'Ana');
    await service.receive('p1', {
      items: [{ productId: 'p1', quantity: 2 }], idempotencyKey: 'receipt-1',
    }, 'Ana');

    expect(stock.restock).toHaveBeenCalledTimes(1);
    expect(receipts.create).toHaveBeenCalledTimes(1);
    // O recebido é derivado das conferências: repetir não soma de novo.
    expect(purchase.items[0].receivedQuantity).toBe(2);
    expect(purchase.status).toBe('partially_received');
  });

  it('o custo do que chegou vale mais do que o combinado', async () => {
    const { service, purchases, stock } = setup();
    const item = {
      productId: 'p1', productName: 'Rosas', orderedQuantity: 2, receivedQuantity: 0,
      unitCost: 500, expiresAt: null,
    };
    const purchase = {
      _id: PURCHASE_ID, number: 'CP-1', status: 'ordered', supplierId: 's1', total: 1000,
      items: [item],
      save: jest.fn().mockImplementation(async () => ({ status: 'partially_received', items: [item] })),
    };
    purchases.findById.mockReturnValue(exec(purchase));

    await service.receive('p1', {
      items: [{ productId: 'p1', quantity: 1, unitCost: 640 }],
      idempotencyKey: 'receipt-3',
    }, 'Ana');

    expect(stock.restock).toHaveBeenCalledWith('p1', 1, 'Recebimento CP-1', 'Ana',
      expect.objectContaining({ cost: 640 }));
  });

  describe('conferência simultânea da mesma chave', () => {
    /** Duas conferências no ar ao mesmo tempo: o índice único decide. */
    function racing(createError: unknown, racedReceipt: unknown) {
      const ctx = setup();
      const item = {
        productId: 'p1', productName: 'Rosas', orderedQuantity: 2, receivedQuantity: 0,
        unitCost: 500, expiresAt: null,
      };
      const purchase = {
        _id: PURCHASE_ID, number: 'CP-1', status: 'ordered', supplierId: 's1', total: 1000,
        items: [item],
        save: jest.fn().mockImplementation(async () => ({ status: 'partially_received', items: [item] })),
      };
      ctx.purchases.findById.mockReturnValue(exec(purchase));
      ctx.receipts.create.mockRejectedValue(createError);
      // Primeira leitura (antes do insert) não acha; a do catch acha o vencedor.
      ctx.receipts.findOne
        .mockReturnValueOnce(exec(null))
        .mockReturnValue(exec(racedReceipt));
      return ctx;
    }

    const receipt = {
      _id: 'receipt-1',
      lines: [{ productId: 'p1', quantity: 2, state: 'applied' }],
    };

    it('perder a corrida reaproveita a conferência do vencedor', async () => {
      const { service, receipts, stock } = racing({ code: 11000 }, receipt);

      await service.receive('p1', {
        items: [{ productId: 'p1', quantity: 2 }], idempotencyKey: 'receipt-race',
      }, 'Ana');

      expect(receipts.create).toHaveBeenCalledTimes(1);
      // A conferência do vencedor já entrou no estoque: repetir não duplica.
      expect(stock.restock).not.toHaveBeenCalled();
    });

    it('erro que não é de chave duplicada sobe em vez de virar sucesso', async () => {
      const { service } = racing(new Error('mongo indisponível'), receipt);

      await expect(service.receive('p1', {
        items: [{ productId: 'p1', quantity: 2 }], idempotencyKey: 'receipt-race',
      }, 'Ana')).rejects.toThrow('mongo indisponível');
    });

    it('duplicata sem documento correspondente também falha alto', async () => {
      const duplicate = { code: 11000 };
      const { service } = racing(duplicate, null);

      await expect(service.receive('p1', {
        items: [{ productId: 'p1', quantity: 2 }], idempotencyKey: 'receipt-race',
      }, 'Ana')).rejects.toBe(duplicate);
    });
  });

  it('id inválido não vira consulta: não há conferência para o que não é id', async () => {
    const { service, receipts } = setup();

    await expect(service.listReceipts('nao-e-um-id')).resolves.toEqual([]);
    expect(receipts.find).not.toHaveBeenCalled();
  });

  it('sugere o que falta a partir do estoque atual', async () => {
    const { service, products } = setup();
    products.find.mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([
        { id: 'p1', name: 'Rosas', stock: 1, lowStockThreshold: 3, cost: 500 },
        { id: 'p2', name: 'Lírios', stock: 0, lowStockThreshold: 0, cost: null },
      ]),
    });

    const suggestions = await service.suggestions();

    // Limite (3) + cobertura (7) - saldo (1) = 9.
    expect(suggestions[0]).toMatchObject({ productId: 'p1', suggestedQuantity: 9, unitCost: 500 });
    // Nunca sugere zero: se está no limite, comprar alguma coisa é o mínimo.
    expect(suggestions[1]).toMatchObject({ suggestedQuantity: 7, unitCost: 0 });
  });
});
