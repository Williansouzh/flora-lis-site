import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0009-inventory-items';

jest.setTimeout(60_000);

describe('0009-inventory-items', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const tenantA = new Types.ObjectId();
  const tenantB = new Types.ObjectId();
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
    for (const name of [
      'products',
      'inventoryitems',
      'variantinventorylinks',
    ]) {
      const collection = connection.db!.collection(name);
      await collection.deleteMany({});
      await collection.dropIndexes().catch(() => undefined);
    }
  });

  it('cria um finished_good compartilhado pelas variants do Product', async () => {
    const productId = new Types.ObjectId();
    await connection.db!.collection('products').insertOne({
      _id: productId,
      tenantId: tenantA,
      name: 'Buquê clássico',
      stock: 8,
      isActive: true,
      variants: [
        { id: 'var_111111111111111111111111', isActive: true },
        { id: 'var_222222222222222222222222', isActive: false },
      ],
    });

    await run();

    const items = await connection.db!.collection('inventoryitems').find({}).toArray();
    const links = await connection.db!.collection('variantinventorylinks')
      .find({}).sort({ variantId: 1 }).toArray();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      tenantId: tenantA,
      code: `FG-${String(productId).toUpperCase()}`,
      name: 'Buquê clássico',
      type: 'finished_good',
      unit: 'unit',
      lotTracked: true,
      defaultShelfLifeDays: null,
      isActive: true,
      sourceKey: `legacy-product:${productId}`,
    });
    expect(links).toHaveLength(2);
    expect(links.map((link) => link.isActive)).toEqual([true, true]);
    expect(links.map((link) => String(link.inventoryItemId)))
      .toEqual([String(items[0]._id), String(items[0]._id)]);
    expect(await connection.db!.collection('products').findOne({ _id: productId }))
      .toMatchObject({ stock: 8 });
  });

  it('é idempotente e também cobre Product sem variants', async () => {
    const productId = new Types.ObjectId();
    await connection.db!.collection('products').insertOne({
      _id: productId,
      tenantId: tenantA,
      name: 'Cartão',
      stock: 3,
      variants: [],
    });

    await run();
    const first = await connection.db!.collection('inventoryitems').findOne({});
    await run();
    const second = await connection.db!.collection('inventoryitems').findOne({});

    expect(await connection.db!.collection('inventoryitems').countDocuments())
      .toBe(1);
    expect(await connection.db!.collection('variantinventorylinks').countDocuments())
      .toBe(0);
    expect(second?._id).toEqual(first?._id);
    expect(second?.updatedAt).toEqual(first?.updatedAt);
  });

  it('permite código igual em tenants diferentes e bloqueia no mesmo tenant', async () => {
    await run();
    const items = connection.db!.collection('inventoryitems');
    await items.insertMany([
      {
        tenantId: tenantA,
        code: 'ROSA',
        name: 'Rosa A',
        type: 'material',
        unit: 'stem',
      },
      {
        tenantId: tenantB,
        code: 'ROSA',
        name: 'Rosa B',
        type: 'material',
        unit: 'stem',
      },
    ]);

    await expect(items.insertOne({
      tenantId: tenantA,
      code: 'ROSA',
      name: 'Duplicada',
      type: 'material',
      unit: 'stem',
    })).rejects.toMatchObject({ code: 11000 });
  });

  it('falha quando a dependência 001 não foi aplicada', async () => {
    await connection.db!.collection('products').insertOne({
      tenantId: tenantA,
      name: 'Produto legado',
      variants: [{ label: 'M', price: 1000 }],
    });

    await expect(run()).rejects.toThrow('execute 0008 primeiro');
  });
});
