import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0008-variant-identities';

jest.setTimeout(60_000);

describe('0008-variant-identities', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const tenantA = new Types.ObjectId();
  const tenantB = new Types.ObjectId();
  const run = () =>
    migration.up({ connection, log: (): void => undefined });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    const products = connection.db!.collection('products');
    await products.deleteMany({});
    await products.dropIndexes().catch(() => undefined);
  });

  it('preserva label/preço e gera identidade determinística', async () => {
    const products = connection.db!.collection('products');
    const inserted = await products.insertOne({
      tenantId: tenantA,
      name: 'Buquê',
      variants: [{ label: 'M', price: 12000 }],
    });

    await run();
    const first = await products.findOne({ _id: inserted.insertedId });
    await run();
    const second = await products.findOne({ _id: inserted.insertedId });

    expect(first?.variants[0]).toMatchObject({
      label: 'M',
      price: 12000,
      isActive: true,
      inventoryPolicy: 'shared_product',
    });
    expect(first?.variants[0].id).toMatch(/^var_[a-f0-9]{24}$/);
    expect(second?.variants[0].id).toBe(first?.variants[0].id);
  });

  it('normaliza SKU e permite o mesmo SKU em tenants diferentes', async () => {
    const products = connection.db!.collection('products');
    await products.insertMany([
      { tenantId: tenantA, variants: [{ label: 'M', price: 1, sku: ' buq-m ' }] },
      { tenantId: tenantB, variants: [{ label: 'M', price: 1, sku: 'BUQ-M' }] },
    ]);

    await expect(run()).resolves.toBeUndefined();
    const rows = await products.find({}).sort({ tenantId: 1 }).toArray();
    expect(rows.map((row) => row.variants[0].sku)).toEqual(['BUQ-M', 'BUQ-M']);
  });

  it('recusa SKU duplicado dentro do tenant antes de criar o índice', async () => {
    const products = connection.db!.collection('products');
    await products.insertMany([
      { tenantId: tenantA, variants: [{ label: 'M', price: 1, sku: 'DUP' }] },
      { tenantId: tenantA, variants: [{ label: 'G', price: 2, sku: 'dup' }] },
    ]);

    await expect(run()).rejects.toThrow(
      'SKU de variação duplicado no tenant: DUP.',
    );
  });

  it('índices permitem produtos sem variants e bloqueiam SKU repetido', async () => {
    const products = connection.db!.collection('products');
    await products.insertMany([
      { tenantId: tenantA, name: 'Sem variant A', variants: [] },
      { tenantId: tenantA, name: 'Sem variant B', variants: [] },
      {
        tenantId: tenantA,
        variants: [
          { label: 'M', price: 1, sku: 'SKU-1' },
          { label: 'Sem SKU', price: 2 },
        ],
      },
      { tenantId: tenantA, variants: [{ label: 'Outra sem SKU', price: 3 }] },
    ]);
    await run();

    await expect(
      products.insertOne({
        tenantId: tenantA,
        variants: [{
          id: 'var_111111111111111111111111',
          label: 'G',
          price: 2,
          sku: 'SKU-1',
          isActive: true,
          inventoryPolicy: 'shared_product',
        }],
      }),
    ).rejects.toMatchObject({ code: 11000 });

    const names = (await products.listIndexes().toArray()).map((index) => index.name);
    expect(names).toContain('tenantId_1_variants_id_1');
    expect(names).toContain('tenantId_1_variants_sku_1');
  });
});
