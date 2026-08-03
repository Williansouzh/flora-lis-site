import type { Model } from 'mongoose';
import type { ProductDocument } from '../products/schemas/product.schema';
import type { StockLotDocument } from '../stock/schemas/stock-lot.schema';
import type { StockMovementDocument } from '../stock/schemas/stock-movement.schema';
import { MetricsInventoryQueryService } from './metrics-inventory-query.service';

describe('MetricsInventoryQueryService', () => {
  const productsAggregate = jest.fn(), movementsAggregate = jest.fn(), lotsAggregate = jest.fn();
  const service = new MetricsInventoryQueryService(
    { aggregate: productsAggregate } as unknown as Model<ProductDocument>,
    { aggregate: movementsAggregate } as unknown as Model<StockMovementDocument>,
    { aggregate: lotsAggregate } as unknown as Model<StockLotDocument>,
  );
  beforeEach(() => { productsAggregate.mockReset(); movementsAggregate.mockReset(); lotsAggregate.mockReset(); });

  it('normalizes signed movements into known absolute buckets', async () => {
    movementsAggregate.mockResolvedValue([
      { _id: 'entrada', units: 10 }, { _id: 'venda', units: 4 }, { _id: 'perda', units: 2 }, { _id: 'future', units: 99 },
    ]);
    const since = new Date('2026-08-01');
    await expect(service.movementsSince(since)).resolves.toEqual({ entrada: 10, venda: 4, perda: 2, ajuste: 0 });
    expect(movementsAggregate.mock.calls[0][0][0]).toEqual({ $match: { createdAt: { $gte: since } } });
  });

  it('returns inventory valuation and honest empty defaults', async () => {
    const row = { products: 3, units: 12, valuationCost: 5000, valuationRetail: 9000, lowStock: 1, outOfStock: 1 };
    productsAggregate.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    await expect(service.inventory()).resolves.toEqual(row);
    await expect(service.inventory()).resolves.toEqual({ products: 0, units: 0, valuationCost: 0, valuationRetail: 0, lowStock: 0, outOfStock: 0 });
    expect(JSON.stringify(productsAggregate.mock.calls[0][0])).toContain('discountPrice');
  });

  it('filters only positive dated lots up to the horizon and defaults to zero', async () => {
    const horizon = new Date('2026-08-10');
    lotsAggregate.mockResolvedValueOnce([{ lots: 2, units: 7 }]).mockResolvedValueOnce([]);
    await expect(service.expiringUntil(horizon)).resolves.toEqual({ lots: 2, units: 7 });
    await expect(service.expiringUntil(horizon)).resolves.toEqual({ lots: 0, units: 0 });
    expect(lotsAggregate.mock.calls[0][0][0]).toEqual({
      $match: { quantity: { $gt: 0 }, expiresAt: { $ne: null, $lte: horizon } },
    });
  });
});
