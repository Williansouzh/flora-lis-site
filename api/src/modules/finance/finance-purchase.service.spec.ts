import { BadRequestException } from '@nestjs/common';
import { FinancePurchaseService } from './finance-purchase.service';

const exec = (value: unknown) => ({ exec: jest.fn().mockResolvedValue(value) });
const dto = {
  supplierId: 's1',
  items: [{ productId: 'p1', quantity: 2, unitCost: 500 }],
  freightAmount: 100,
  discountAmount: 100,
  paymentPlan: [{ dueDate: '2026-09-01T00:00:00.000Z', amount: 1000 }],
};

function setup() {
  const suppliers = { findById: jest.fn() };
  const categories = { findOne: jest.fn() };
  const entries = { findOneAndUpdate: jest.fn() };
  const purchases = { create: jest.fn(), findById: jest.fn() };
  const products = { find: jest.fn() };
  const stock = { restock: jest.fn() };
  return {
    service: new FinancePurchaseService(suppliers as never, categories as never, entries as never,
      purchases as never, products as never, stock as never),
    suppliers, categories, entries, purchases, products, stock,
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
    await expect(service.receive('p1', { items: [] }, 'Ana')).rejects.toThrow('Compra não pode ser recebida.');
    await expect(service.receive('p1', { items: [{ productId: 'p1', quantity: 1 }] }, 'Ana'))
      .rejects.toThrow('Quantidade recebida excede a compra.');
    expect(stock.restock).not.toHaveBeenCalled();
  });

  it('restocks with frozen cost and tracks partial then complete receipt', async () => {
    const { service, purchases, stock } = setup();
    const item = { productId: 'p1', orderedQuantity: 2, receivedQuantity: 0, unitCost: 500, expiresAt: new Date('2026-10-01') };
    const purchase = { number: 'CP-1', status: 'ordered', items: [item], save: jest.fn().mockImplementation(async function () { return { status: purchase.status }; }) };
    purchases.findById.mockReturnValue(exec(purchase));
    await expect(service.receive('p1', { items: [{ productId: 'p1', quantity: 1 }] }, 'Ana'))
      .resolves.toEqual({ status: 'partially_received' });
    await expect(service.receive('p1', { items: [{ productId: 'p1', quantity: 1, expiresAt: '2026-11-01' }] }, 'Ana'))
      .resolves.toEqual({ status: 'received' });
    expect(stock.restock).toHaveBeenNthCalledWith(1, 'p1', 1, 'Recebimento CP-1', 'Ana',
      { cost: 500, expiresAt: new Date('2026-10-01').toISOString() });
  });
});
