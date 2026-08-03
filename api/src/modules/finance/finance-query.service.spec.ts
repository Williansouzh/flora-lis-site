import { NotFoundException } from '@nestjs/common';
import { FinanceQueryService } from './finance-query.service';

const exec = (value: unknown) => ({ exec: jest.fn().mockResolvedValue(value) });
const sorted = (value: unknown) => ({ sort: jest.fn().mockReturnValue(exec(value)) });
const limited = (value: unknown) => ({ limit: jest.fn().mockReturnValue(exec(value)) });

function setup() {
  const suppliers = { find: jest.fn(), create: jest.fn(), findByIdAndUpdate: jest.fn() };
  const categories = { updateOne: jest.fn(), find: jest.fn() };
  const accounts = { updateOne: jest.fn(), find: jest.fn() };
  const entries = { updateMany: jest.fn(), find: jest.fn(), aggregate: jest.fn() };
  const settlements = { aggregate: jest.fn() };
  const purchases = { find: jest.fn() };
  for (const model of [categories, accounts]) model.updateOne.mockReturnValue(exec({}));
  return {
    service: new FinanceQueryService(suppliers as never, categories as never, accounts as never,
      entries as never, settlements as never, purchases as never),
    suppliers, categories, accounts, entries, settlements, purchases,
  };
}

describe('FinanceQueryService', () => {
  it('bootstraps all system categories and accounts idempotently', async () => {
    const { service, categories, accounts } = setup();
    await service.bootstrap();
    expect(categories.updateOne).toHaveBeenCalledTimes(5);
    expect(accounts.updateOne).toHaveBeenCalledTimes(3);
    expect(categories.updateOne).toHaveBeenCalledWith(
      { systemKey: 'purchases' }, expect.objectContaining({ $setOnInsert: expect.objectContaining({ active: true }) }), { upsert: true },
    );
  });

  it('normalizes supplier documents and rejects a missing archive target', async () => {
    const { service, suppliers } = setup();
    suppliers.create.mockResolvedValue({ id: 's1' });
    await service.createSupplier({ name: 'Flores', document: '12.345/0001-90' });
    expect(suppliers.create).toHaveBeenCalledWith(expect.objectContaining({ document: '12345000190' }));
    suppliers.findByIdAndUpdate.mockReturnValue(exec(null));
    await expect(service.archiveSupplier('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns sorted suppliers and an archived supplier', async () => {
    const { service, suppliers } = setup();
    suppliers.find.mockReturnValue(sorted([{ id: 's1' }]));
    suppliers.findByIdAndUpdate.mockReturnValue(exec({ id: 's1', active: false }));
    await expect(service.listSuppliers()).resolves.toEqual([{ id: 's1' }]);
    await expect(service.archiveSupplier('s1')).resolves.toMatchObject({ active: false });
  });

  it('bootstraps and returns active configuration concurrently', async () => {
    const { service, categories, accounts } = setup();
    categories.find.mockReturnValue(sorted(['category']));
    accounts.find.mockReturnValue(sorted(['account']));
    await expect(service.configuration()).resolves.toEqual({ categories: ['category'], accounts: ['account'] });
  });

  it('marks overdue entries and applies optional filters and limits', async () => {
    const { service, entries } = setup();
    entries.updateMany.mockReturnValue(exec({ modifiedCount: 1 }));
    const sort = jest.fn().mockReturnValue(limited(['entry']));
    entries.find.mockReturnValue({ sort });
    await expect(service.listEntries({ direction: 'payable', status: 'overdue' })).resolves.toEqual(['entry']);
    expect(entries.find).toHaveBeenCalledWith({ direction: 'payable', status: 'overdue' });
    expect(sort).toHaveBeenCalledWith({ dueDate: 1, createdAt: -1 });
  });

  it('combines dashboard aggregates and exposes cash flow and purchases', async () => {
    const { service, categories, accounts, entries, settlements, purchases } = setup();
    entries.updateMany.mockReturnValue(exec({}));
    categories.find.mockReturnValue(sorted([]));
    accounts.find.mockReturnValue(exec(['account']));
    entries.aggregate.mockReturnValueOnce(exec(['summary'])).mockReturnValueOnce(exec(['projected'])).mockReturnValueOnce(exec(['flow']));
    settlements.aggregate.mockReturnValue(exec(['realized']));
    purchases.find.mockReturnValue({ sort: jest.fn().mockReturnValue(limited(['purchase'])) });
    await expect(service.dashboard()).resolves.toEqual({
      summary: ['summary'], realizedThisMonth: ['realized'], projected30Days: ['projected'], accounts: ['account'],
    });
    await expect(service.cashFlow(new Date('2026-01-01'), new Date('2026-02-01'))).resolves.toEqual(['flow']);
    await expect(service.listPurchases()).resolves.toEqual(['purchase']);
  });
});
