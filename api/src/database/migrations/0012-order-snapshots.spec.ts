import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0012-order-snapshots';

jest.setTimeout(60_000);

describe('0012-order-snapshots', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const run = () => migration.up({ connection, log: (): void => undefined });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });
  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });
  beforeEach(async () => {
    await connection.db!.collection('orders').deleteMany({});
    await connection.db!.collection('products').deleteMany({});
  });

  it('vincula somente product+label inequívoco no mesmo tenant', async () => {
    const tenantA = new Types.ObjectId();
    const tenantB = new Types.ObjectId();
    const productId = new Types.ObjectId();
    await connection.db!.collection('products').insertMany([
      {
        _id: productId, tenantId: tenantA, sku: 'BASE-A',
        variants: [{ id: 'var_a', label: 'M', sku: 'SKU-A' }],
      },
      {
        tenantId: tenantB, sku: 'BASE-B',
        variants: [{ id: 'var_b', label: 'M', sku: 'SKU-B' }],
      },
    ]);
    await connection.db!.collection('orders').insertMany([
      { tenantId: tenantA, items: [{ productId: String(productId), variantLabel: 'M' }] },
      { tenantId: tenantB, items: [{ productId: String(productId), variantLabel: 'M' }] },
    ]);

    await run();
    const orders = await connection.db!.collection('orders')
      .find({}).sort({ tenantId: 1 }).toArray();
    const linked = orders.find((order) => order.tenantId.equals(tenantA));
    const isolated = orders.find((order) => order.tenantId.equals(tenantB));
    expect(linked?.items[0]).toMatchObject({ variantId: 'var_a', sku: 'SKU-A' });
    expect(isolated?.items[0].variantId).toBeUndefined();
    expect(orders.every((order) => order.snapshotVersion === 'legacy')).toBe(true);
  });

  it('não inventa variant em label ausente ou ambíguo e é idempotente', async () => {
    const tenantId = new Types.ObjectId();
    const productId = new Types.ObjectId();
    await connection.db!.collection('products').insertOne({
      _id: productId, tenantId,
      variants: [
        { id: 'var_1', label: 'M' },
        { id: 'var_2', label: 'M' },
      ],
    });
    await connection.db!.collection('orders').insertOne({
      tenantId,
      items: [
        { productId: String(productId), variantLabel: 'M' },
        { productId: String(productId), variantLabel: 'X' },
      ],
    });
    await run();
    await run();
    const order = await connection.db!.collection('orders').findOne({});
    expect(order?.items.every((item: Record<string, unknown>) => !item.variantId))
      .toBe(true);
    expect(order?.snapshotVersion).toBe('legacy');
  });
});
