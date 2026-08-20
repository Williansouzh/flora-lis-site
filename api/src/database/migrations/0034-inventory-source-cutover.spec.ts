import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0034-inventory-source-cutover';

jest.setTimeout(60_000);

describe('0034-inventory-source-cutover', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  it('declara o legado em todas e não troca quem já escolheu', async () => {
    const legada = new Types.ObjectId();
    const canario = new Types.ObjectId();
    await connection.db!.collection('settings').insertMany([
      { tenantId: legada, storeName: 'Loja Legada' },
      { tenantId: canario, storeName: 'Canário', inventorySourceOfTruth: 'balance' },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const settings = connection.db!.collection('settings');
    expect(
      (await settings.findOne({ tenantId: legada }))?.inventorySourceOfTruth,
    ).toBe('product');
    // Quem já tinha trocado não é revertido pela migração.
    expect(
      (await settings.findOne({ tenantId: canario }))?.inventorySourceOfTruth,
    ).toBe('balance');
  });

  it('não remove o campo legado de produto nenhum', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('products').insertOne({
      tenantId,
      name: 'Rosas',
      stock: 7,
    });

    await migration.up({ connection, log: (): void => undefined });

    const product = await connection
      .db!.collection('products')
      .findOne({ name: 'Rosas' });
    expect(product?.stock).toBe(7);
  });
});
