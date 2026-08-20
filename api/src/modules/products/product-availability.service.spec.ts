import { Types } from 'mongoose';
import { ProductAvailabilityService } from './product-availability.service';

const PRODUCT_ID = new Types.ObjectId();
const ITEM_ID = new Types.ObjectId();

function query(value: unknown) {
  return {
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

function build(options: {
  source?: 'product' | 'balance';
  items?: unknown[];
  balances?: unknown[];
} = {}) {
  const settings = {
    findOne: jest
      .fn()
      .mockReturnValue(query({ inventorySourceOfTruth: options.source ?? 'product' })),
  };
  const items = {
    find: jest.fn().mockReturnValue(
      query(
        options.items ?? [
          { _id: ITEM_ID, sourceKey: `legacy-product:${String(PRODUCT_ID)}` },
        ],
      ),
    ),
  };
  const balances = {
    find: jest.fn().mockReturnValue(
      query(
        options.balances ?? [
          { inventoryItemId: ITEM_ID, onHand: 9, reserved: 2, available: 7 },
        ],
      ),
    ),
  };
  return {
    service: new ProductAvailabilityService(
      settings as never,
      items as never,
      balances as never,
    ),
    settings,
    items,
    balances,
  };
}

const PRODUCT = { id: String(PRODUCT_ID), name: 'Rosas', stock: 10 };

describe('ProductAvailabilityService', () => {
  it('no legado, deriva do próprio produto sem consultar saldo', async () => {
    const { service, items, balances } = build({ source: 'product' });

    const [decorated] = await service.decorate([PRODUCT]);

    expect(decorated.availability).toEqual({
      onHand: 10,
      reserved: 0,
      available: 10,
      source: 'product',
    });
    // O cutover não pode custar consulta a quem nem trocou.
    expect(items.find).not.toHaveBeenCalled();
    expect(balances.find).not.toHaveBeenCalled();
  });

  it('com a projeção mandando, responde saldo e reservado', async () => {
    const { service } = build({ source: 'balance' });

    const [decorated] = await service.decorate([PRODUCT]);

    expect(decorated.availability).toEqual({
      onHand: 9,
      reserved: 2,
      available: 7,
      source: 'balance',
    });
  });

  it('soma os locais: a loja vende do que tem, não de um depósito', async () => {
    const otherItem = new Types.ObjectId();
    const { service } = build({
      source: 'balance',
      items: [
        { _id: ITEM_ID, sourceKey: `legacy-product:${String(PRODUCT_ID)}` },
        { _id: otherItem, sourceKey: `legacy-product:${String(PRODUCT_ID)}` },
      ],
      balances: [
        { inventoryItemId: ITEM_ID, onHand: 4, reserved: 1, available: 3 },
        { inventoryItemId: otherItem, onHand: 6, reserved: 0, available: 6 },
      ],
    });

    const [decorated] = await service.decorate([PRODUCT]);

    expect(decorated.availability).toMatchObject({
      onHand: 10,
      reserved: 1,
      available: 9,
    });
  });

  it('produto sem projeção cai no campo legado em vez de fingir zero', async () => {
    const { service } = build({ source: 'balance', items: [], balances: [] });

    const [decorated] = await service.decorate([PRODUCT]);

    expect(decorated.availability).toMatchObject({
      available: 10,
      source: 'product',
    });
  });

  it('página vazia não consulta nada', async () => {
    const { service, settings } = build({ source: 'balance' });

    await expect(service.decorate([])).resolves.toEqual([]);
    expect(settings.findOne).not.toHaveBeenCalled();
  });

  it('lê os saldos da página inteira em duas consultas, não uma por produto', async () => {
    const { service, items, balances } = build({ source: 'balance' });

    await service.decorate([
      PRODUCT,
      { id: String(new Types.ObjectId()), name: 'Lírios', stock: 3 },
      { id: String(new Types.ObjectId()), name: 'Tulipas', stock: 1 },
    ]);

    expect(items.find).toHaveBeenCalledTimes(1);
    expect(balances.find).toHaveBeenCalledTimes(1);
  });
});
