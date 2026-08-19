import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0016-stock-balance-projection';

jest.setTimeout(60_000);

describe('0016-stock-balance-projection', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const tenantA = new Types.ObjectId();
  const tenantB = new Types.ObjectId();

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    for (const name of [
      'products',
      'inventoryitems',
      'stocklocations',
      'stockbalances',
      'stockmovements',
    ]) {
      await connection.db!.collection(name).deleteMany({});
    }
  });

  const context = () => ({ connection, log: (): void => undefined });

  it('importa saldo com movimento de abertura e é reexecutável', async () => {
    const comEstoque = new Types.ObjectId();
    const zerado = new Types.ObjectId();
    await connection.db!.collection('products').insertMany([
      { _id: comEstoque, tenantId: tenantA, name: 'Rosas', stock: 7 },
      { _id: zerado, tenantId: tenantA, name: 'Lírios', stock: 0 },
      { _id: new Types.ObjectId(), tenantId: tenantB, name: 'Tulipas', stock: 3 },
    ]);

    await migration.up(context());
    await migration.up(context());

    const balances = connection.db!.collection('stockbalances');
    const movements = connection.db!.collection('stockmovements');
    const locations = connection.db!.collection('stocklocations');

    // Um local padrão por loja, nunca dois.
    expect(await locations.countDocuments({})).toBe(2);
    expect(await locations.countDocuments({ isDefault: true })).toBe(2);
    expect(await balances.countDocuments({})).toBe(3);

    const item = await connection
      .db!.collection('inventoryitems')
      .findOne({ tenantId: tenantA, sourceKey: `legacy-product:${String(comEstoque)}` });
    const balance = await balances.findOne({
      tenantId: tenantA,
      inventoryItemId: item!._id,
    });
    expect(balance).toMatchObject({
      onHand: 7,
      reserved: 0,
      available: 7,
      version: 0,
    });

    // O saldo importado é sustentado pelo ledger, não inventado.
    const opening = await movements
      .find({ tenantId: tenantA, type: 'opening_balance' })
      .toArray();
    expect(opening).toHaveLength(1);
    expect(opening[0]).toMatchObject({ delta: 7, inventoryItemId: item!._id });

    // Saldo zero não gera movimento: ledger vazio já soma zero.
    const zeroItem = await connection
      .db!.collection('inventoryitems')
      .findOne({ tenantId: tenantA, sourceKey: `legacy-product:${String(zerado)}` });
    expect(
      await balances.findOne({ inventoryItemId: zeroItem!._id }),
    ).toMatchObject({ onHand: 0, available: 0 });
    expect(
      await movements.countDocuments({ inventoryItemId: zeroItem!._id }),
    ).toBe(0);
  });

  it('complementa item de inventário ausente sem tocar em Product.stock', async () => {
    const productId = new Types.ObjectId();
    await connection.db!.collection('products').insertOne({
      _id: productId,
      tenantId: tenantA,
      name: 'Produto novo',
      stock: 4,
    });

    await migration.up(context());

    const item = await connection
      .db!.collection('inventoryitems')
      .findOne({ tenantId: tenantA, sourceKey: `legacy-product:${String(productId)}` });
    expect(item).toMatchObject({ type: 'finished_good', unit: 'unit' });
    const product = await connection
      .db!.collection('products')
      .findOne({ _id: productId });
    expect(product?.stock).toBe(4);
  });

  it('aplica unicidade de saldo por loja, item e local', async () => {
    await migration.up(context());
    const balances = connection.db!.collection('stockbalances');
    const inventoryItemId = new Types.ObjectId();
    const locationId = new Types.ObjectId();
    const record = { inventoryItemId, locationId };

    await balances.insertOne({ tenantId: tenantA, ...record });
    await expect(
      balances.insertOne({ tenantId: tenantA, ...record }),
    ).rejects.toMatchObject({ code: 11000 });
    await expect(
      balances.insertOne({ tenantId: tenantB, ...record }),
    ).resolves.toBeDefined();
  });
});
