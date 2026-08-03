import type { ProductsRepository } from '../products/products.repository';
import type { SettingsService } from './settings.service';
import { DailyPickService } from './daily-pick.service';

function setup() {
  const settings = {
    getSettings: jest.fn().mockResolvedValue({
      dailyPickProductId: 'product-1',
      deliveryTimeCutoffHour: 16,
    }),
  };
  const products = {
    findById: jest.fn().mockResolvedValue({
      id: 'product-1',
      isActive: true,
      stock: 2,
    }),
  };
  return {
    service: new DailyPickService(
      settings as unknown as SettingsService,
      products as unknown as ProductsRepository,
    ),
    settings,
    products,
  };
}

describe('DailyPickService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([undefined, '', '   '])('returns null without a selected product (%p)', async (id) => {
    const { service, settings, products } = setup();
    settings.getSettings.mockResolvedValue({ dailyPickProductId: id });

    await expect(service.current()).resolves.toBeNull();
    expect(products.findById).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', null],
    ['inactive', { id: 'product-1', isActive: false, stock: 2 }],
    ['sold out', { id: 'product-1', isActive: true, stock: 0 }],
  ])('returns null for a %s product', async (_label, product) => {
    const { service, products } = setup();
    products.findById.mockResolvedValue(product);

    await expect(service.current()).resolves.toBeNull();
  });

  it('returns the absolute cutoff in the store timezone', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-02T12:00:00.000Z'));
    const { service } = setup();

    await expect(service.current()).resolves.toEqual({
      product: expect.objectContaining({ id: 'product-1' }),
      // 16h em São Paulo (UTC-3) corresponde a 19h UTC.
      availableUntil: '2026-08-02T19:00:00.000Z',
    });
  });

  it('uses the default 16h cutoff when configuration is absent', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-02T12:00:00.000Z'));
    const { service, settings } = setup();
    settings.getSettings.mockResolvedValue({ dailyPickProductId: ' product-1 ' });

    await expect(service.current()).resolves.toMatchObject({
      availableUntil: '2026-08-02T19:00:00.000Z',
    });
  });

  it('closes after the cutoff instead of rolling urgency to another day', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T02:30:00.000Z'));
    const { service, settings } = setup();
    settings.getSettings.mockResolvedValue({
      dailyPickProductId: 'product-1',
      deliveryTimeCutoffHour: 23,
    });

    // Ainda são 23h30 de 02/08 no relógio da loja (UTC-3).
    await expect(service.current()).resolves.toBeNull();
  });
});
