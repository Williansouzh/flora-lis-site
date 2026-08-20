import type { CompositionsRepository } from '../compositions/compositions.repository';
import { OrderSnapshotService } from './order-snapshot.service';

describe('OrderSnapshotService', () => {
  it('copia a versão publicada sem manter referências mutáveis', async () => {
    const line = {
      inventoryItemId: '507f1f77bcf86cd799439011', quantity: 12, unit: 'stem',
      expectedWastePercent: 5, required: true, flexibleGroup: 'rosas',
    };
    const compositions = {
      findTemplateByVariantId: jest.fn().mockResolvedValue({
        id: 'template-1', status: 'active', publishedVersionId: 'version-1',
      }),
      findVersionById: jest.fn().mockResolvedValue({
        id: 'version-1', version: 3, state: 'published', lines: [line],
      }),
    } as unknown as CompositionsRepository;
    const service = new OrderSnapshotService(compositions);

    const snapshot = await service.composition({
      id: 'var_111111111111111111111111', productionPolicy: 'composition',
    } as never);
    line.quantity = 99;

    expect(snapshot).toEqual({
      templateId: 'template-1', versionId: 'version-1', version: 3,
      lines: [expect.objectContaining({ quantity: 12, flexibleGroup: 'rosas' })],
    });
  });

  it('não consulta composição para produto acabado e gera evento sem PII', async () => {
    const compositions = {
      findTemplateByVariantId: jest.fn(),
    } as unknown as CompositionsRepository;
    const service = new OrderSnapshotService(compositions);
    await expect(service.composition({ productionPolicy: 'finished_good' } as never))
      .resolves.toBeNull();
    expect(compositions.findTemplateByVariantId).not.toHaveBeenCalled();

    expect(service.placedPayload('order-1', [{
      productId: 'product-1', name: 'Rosas', variantLabel: 'M',
      variantId: 'var_1', sku: 'ROS-M', unitPrice: 1000, unitCost: 500,
      quantity: 1, pricingSnapshot: service.pricing(1200, 1000),
      compositionSnapshot: null,
    }], { total: 1000, origin: 'storefront' })).toEqual({
      eventVersion: 1,
      orderId: 'order-1',
      total: 1000,
      origin: 'storefront',
      snapshotVersion: 'order-snapshot/v1',
      items: [{
        productId: 'product-1', variantId: 'var_1', sku: 'ROS-M',
        pricingVersion: 'order-item-price/v1', compositionVersion: null,
      }],
    });
  });

  it('recusa snapshot de composição acima de 64 KiB', async () => {
    const compositions = {
      findTemplateByVariantId: jest.fn().mockResolvedValue({
        id: 'template-1', status: 'active', publishedVersionId: 'version-1',
      }),
      findVersionById: jest.fn().mockResolvedValue({
          id: 'version-1', version: 1,
          state: 'published',
          lines: Array.from({ length: 700 }, (_, index) => ({
            inventoryItemId: `inventory-${index}-${'x'.repeat(80)}`,
            quantity: 1, unit: 'stem', expectedWastePercent: 0,
            required: true, flexibleGroup: null,
          })),
      }),
    } as unknown as CompositionsRepository;

    await expect(new OrderSnapshotService(compositions).composition({
      id: 'var_111111111111111111111111', productionPolicy: 'composition',
    } as never)).rejects.toThrow('excede o limite de 64 KiB');
  });
});
