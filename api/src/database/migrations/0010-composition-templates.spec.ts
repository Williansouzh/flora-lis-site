import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0010-composition-templates';

jest.setTimeout(60_000);

describe('0010-composition-templates', () => {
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
      'compositiontemplates',
      'compositionversions',
    ]) {
      const collection = connection.db!.collection(name);
      await collection.deleteMany({});
      await collection.dropIndexes().catch(() => undefined);
    }
  });

  it('define finished_good sem criar composição opt-out', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('products').insertMany([
      {
        tenantId,
        variants: [
          { id: 'var_111111111111111111111111' },
          {
            id: 'var_222222222222222222222222',
            productionPolicy: 'composition',
          },
        ],
      },
      { tenantId, variants: [] },
    ]);

    await run();

    const product = await connection.db!.collection('products').findOne({
      'variants.id': 'var_111111111111111111111111',
    });
    expect(product?.variants).toEqual([
      {
        id: 'var_111111111111111111111111',
        productionPolicy: 'finished_good',
      },
      {
        id: 'var_222222222222222222222222',
        productionPolicy: 'composition',
      },
    ]);
    expect(
      await connection.db!.collection('compositiontemplates').countDocuments(),
    ).toBe(0);
  });

  it('é idempotente e cria unicidade por tenant/variant e template/versão', async () => {
    const tenantId = new Types.ObjectId();
    const templateId = new Types.ObjectId();
    await run();
    await run();

    const templates = connection.db!.collection('compositiontemplates');
    await templates.insertOne({
      tenantId,
      variantId: 'var_111111111111111111111111',
    });
    await expect(
      templates.insertOne({
        tenantId,
        variantId: 'var_111111111111111111111111',
      }),
    ).rejects.toMatchObject({ code: 11000 });

    const versions = connection.db!.collection('compositionversions');
    await versions.insertOne({ tenantId, templateId, version: 1 });
    await expect(
      versions.insertOne({ tenantId, templateId, version: 1 }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});

