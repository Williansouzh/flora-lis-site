import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0021-delivery-promise';

jest.setTimeout(60_000);

describe('0021-delivery-promise', () => {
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

  it('cria TTL e não inventa promessa para pedido antigo', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('orders').insertOne({
      tenantId,
      deliveryDate: '2026-08-01',
      deliveryTimeWindow: 'manha',
      deliveryFee: 1500,
    });
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const indexes = await connection
      .db!.collection('deliverypromises')
      .indexes();
    expect(indexes.find((index) => index.name === 'expiresAt_1')).toMatchObject({
      expireAfterSeconds: 24 * 60 * 60,
    });
    expect(
      await connection.db!.collection('deliverypromises').countDocuments({}),
    ).toBe(0);

    // A leitura do pedido antigo continua sendo o que ele já congelou.
    const order = await connection.db!.collection('orders').findOne({ tenantId });
    expect(order).toMatchObject({
      deliveryDate: '2026-08-01',
      deliveryFee: 1500,
    });
    expect(order?.promiseSnapshotVersion).toBeUndefined();
  });
});
