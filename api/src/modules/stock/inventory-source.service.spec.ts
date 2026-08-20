import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { InventorySourceService } from './inventory-source.service';
import type { SettingsService } from '../settings/settings.service';
import type { ProductsRepository } from '../products/products.repository';
import type { StockBalancesRepository } from './stock-balances.repository';
import type { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import type { StockBalanceService } from './stock-balance.service';
import type { StockReconciliationRepository } from './stock-reconciliation.repository';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { AuthenticatedUser } from 'src/common/roles';

const ACTOR: AuthenticatedUser = {
  sub: 'user-1',
  email: 'dona@loja.test',
  name: 'Dona',
  role: 'master',
};
const PRODUCT_ID = new Types.ObjectId();

function build(options: {
  source?: 'product' | 'balance';
  balance?: Record<string, number> | null;
  run?: unknown;
  legacyDivergences?: number;
  productsWithoutBalance?: number;
} = {}) {
  const settings = {
    getSettings: jest
      .fn()
      .mockResolvedValue({ inventorySourceOfTruth: options.source ?? 'product' }),
    update: jest.fn().mockResolvedValue(undefined),
  } as unknown as SettingsService;
  const products = {
    decrementStock: jest.fn().mockResolvedValue({ stock: 8 }),
    mirrorStock: jest.fn().mockResolvedValue({ stock: 8 }),
    findById: jest.fn().mockResolvedValue({ id: String(PRODUCT_ID), name: 'Rosas', stock: 10 }),
    findWithLegacyStock: jest.fn().mockImplementation(() =>
      Promise.resolve([
        // O produto coberto pela projeção nunca conta como pendência.
        { id: String(PRODUCT_ID), name: 'Rosas', stock: 10 },
        ...Array.from({ length: uncovered }, (_, index) => ({
          id: String(new Types.ObjectId()),
          name: `Sem projeção ${index}`,
          stock: 4,
        })),
      ]),
    ),
  } as unknown as ProductsRepository;
  const uncovered = options.productsWithoutBalance ?? 0;
  const coveredItemId = new Types.ObjectId();
  const balances = {
    findOne: jest
      .fn()
      .mockResolvedValue(options.balance === undefined ? { onHand: 9, reserved: 2, available: 7 } : options.balance),
    distinctItemsWithBalance: jest.fn().mockResolvedValue([coveredItemId]),
  } as unknown as StockBalancesRepository;
  const inventoryItems = {
    // O item coberto aponta para o produto pelo vínculo do backfill.
    findManyByIds: jest.fn().mockResolvedValue([
      { _id: coveredItemId, sourceKey: `legacy-product:${String(PRODUCT_ID)}` },
    ]),
  } as unknown as InventoryItemsRepository;
  const balanceService = {
    resolveTarget: jest.fn().mockResolvedValue({
      inventoryItemId: new Types.ObjectId(),
      locationId: new Types.ObjectId(),
    }),
  } as unknown as StockBalanceService;
  const reconciliation = {
    findLastCompletedRun: jest.fn().mockResolvedValue(
      options.run === undefined
        ? { _id: new Types.ObjectId(), finishedAt: new Date('2026-08-01') }
        : options.run,
    ),
    countDiscrepancies: jest
      .fn()
      .mockResolvedValue(options.legacyDivergences ?? 0),
  } as unknown as StockReconciliationRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  return {
    service: new InventorySourceService(
      settings, products, balances, balanceService, inventoryItems,
      reconciliation, outbox,
    ),
    settings, products, balances, reconciliation, outbox,
  };
}

const SALE = { productId: String(PRODUCT_ID), productName: 'Rosas', quantity: 2 };

describe('InventorySourceService', () => {
  it('no legado, o débito é o compare-and-swap do campo', async () => {
    const { service, products } = build({ source: 'product' });

    const debit = await service.debitForSale(SALE);

    expect(products.decrementStock).toHaveBeenCalledWith(
      String(PRODUCT_ID), 2, undefined,
    );
    expect(products.mirrorStock).not.toHaveBeenCalled();
    expect(debit).toEqual({ resultingStock: 8, guardedBy: 'product' });
  });

  it('sem saldo no campo, a venda é recusada como sempre', async () => {
    const { service, products } = build({ source: 'product' });
    (products.decrementStock as jest.Mock).mockResolvedValue(null);

    await expect(service.debitForSale(SALE)).resolves.toBeNull();
  });

  it('com a projeção mandando, o campo é só espelho — sem guarda', async () => {
    const { service, products } = build({ source: 'balance' });

    const debit = await service.debitForSale(SALE);

    expect(products.mirrorStock).toHaveBeenCalledWith(String(PRODUCT_ID), -2, undefined);
    expect(products.decrementStock).not.toHaveBeenCalled();
    expect(debit).toEqual({ resultingStock: 8, guardedBy: 'balance' });
  });

  it('reserva recusada derruba a venda só quando a projeção manda', async () => {
    const legacy = build({ source: 'product' });
    await expect(
      legacy.service.assertReservation(null, 'Rosas'),
    ).resolves.toBeUndefined();

    const cutover = build({ source: 'balance' });
    await expect(
      cutover.service.assertReservation(null, 'Rosas'),
    ).rejects.toThrow(ConflictException);
    await expect(
      cutover.service.assertReservation({ id: 'reserva' }, 'Rosas'),
    ).resolves.toBeUndefined();
  });

  it('a disponibilidade vem da projeção quando ela existe', async () => {
    const { service } = build({ source: 'balance' });

    const availability = await service.availability([String(PRODUCT_ID)]);

    expect(availability[0]).toEqual({
      productId: String(PRODUCT_ID),
      onHand: 9,
      reserved: 2,
      available: 7,
      source: 'balance',
    });
  });

  it('sem projeção, responde o campo legado em vez de fingir zero', async () => {
    const { service } = build({ source: 'balance', balance: null });

    const availability = await service.availability([String(PRODUCT_ID)]);

    expect(availability[0]).toMatchObject({
      onHand: 10,
      available: 10,
      source: 'product',
    });
  });

  it('sem conferência concluída, o cutover fica bloqueado', async () => {
    const { service } = build({ run: null });

    const readiness = await service.readiness();

    expect(readiness.ready).toBe(false);
    expect(readiness.blockers[0]).toMatch(/conferência/i);
  });

  it('divergência com o campo legado bloqueia a troca', async () => {
    const { service, settings } = build({ legacyDivergences: 3 });

    await expect(service.switchTo('balance', ACTOR)).rejects.toThrow(
      /3 divergência/,
    );
    expect(settings.update).not.toHaveBeenCalled();
  });

  it('produto sem saldo projetado também bloqueia', async () => {
    const { service } = build({ productsWithoutBalance: 5 });

    const readiness = await service.readiness();

    expect(readiness.ready).toBe(false);
    expect(readiness.blockers[0]).toMatch(/sem saldo projetado/i);
  });

  it('conferência limpa libera a troca e publica o evento', async () => {
    const { service, settings, outbox } = build();

    await service.switchTo('balance', ACTOR);

    expect(settings.update).toHaveBeenCalledWith({
      inventorySourceOfTruth: 'balance',
    });
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'inventory.source-of-truth.switched',
        payload: expect.objectContaining({ from: 'product', to: 'balance' }),
      }),
    );
  });

  it('voltar para o legado nunca é bloqueado', async () => {
    const { service, settings } = build({
      source: 'balance',
      legacyDivergences: 9,
    });

    await service.switchTo('product', ACTOR);

    expect(settings.update).toHaveBeenCalledWith({
      inventorySourceOfTruth: 'product',
    });
  });

  it('trocar para a fonte já vigente não faz nada', async () => {
    const { service, settings, outbox } = build({ source: 'product' });

    await service.switchTo('product', ACTOR);

    expect(settings.update).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});
