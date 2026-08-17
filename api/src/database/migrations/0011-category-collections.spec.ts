import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0011-category-collections';

jest.setTimeout(60_000);

describe('0011-category-collections', () => {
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
    for (const name of [
      'products',
      'categories',
      'collections',
      'collectionproducts',
    ]) {
      const collection = connection.db!.collection(name);
      await collection.deleteMany({});
      await collection.dropIndexes().catch(() => undefined);
    }
  });

  it('cria categorias por tenant e preserva o enum legado', async () => {
    const tenantA = new Types.ObjectId();
    const tenantB = new Types.ObjectId();
    await connection.db!.collection('products').insertMany([
      { tenantId: tenantA, category: 'buques', isActive: true },
      { tenantId: tenantA, category: 'buques', isActive: true },
      { tenantId: tenantB, category: 'buques', isActive: true },
      { tenantId: tenantA, category: 'presentes', isActive: true },
    ]);

    await run();

    expect(await connection.db!.collection('categories').countDocuments()).toBe(3);
    const products = await connection.db!.collection('products').find({}).toArray();
    expect(products.every((product) => product.categoryIds.length === 1)).toBe(true);
    expect(products.map((product) => product.category)).toEqual([
      'buques',
      'buques',
      'buques',
      'presentes',
    ]);
  });

  it('é idempotente e mantém categoryIds sem duplicação', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('products').insertOne({
      tenantId,
      category: 'romance',
    });

    await run();
    await run();

    expect(await connection.db!.collection('categories').countDocuments()).toBe(1);
    const product = await connection.db!.collection('products').findOne({});
    expect(product?.categoryIds).toHaveLength(1);
    expect(await connection.db!.collection('collections').countDocuments()).toBe(0);
  });
});

