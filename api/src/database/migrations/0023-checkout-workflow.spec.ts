import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0023-checkout-workflow';

jest.setTimeout(60_000);

describe('0023-checkout-workflow', () => {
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

  it('desliga o workflow estrito sem tocar em quem já escolheu', async () => {
    const settings = connection.db!.collection('settings');
    const novata = new Types.ObjectId();
    const pioneira = new Types.ObjectId();
    await settings.insertMany([
      { tenantId: novata },
      { tenantId: pioneira, checkoutStrictWorkflow: true },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    expect(await settings.findOne({ tenantId: novata })).toMatchObject({
      checkoutStrictWorkflow: false,
    });
    // Loja que já tinha ligado continua ligada: a migration não reverte escolha.
    expect(await settings.findOne({ tenantId: pioneira })).toMatchObject({
      checkoutStrictWorkflow: true,
    });

    const indexes = await connection
      .db!.collection('checkoutattempts')
      .indexes();
    expect(indexes.find((index) => index.name === 'createdAt_1')).toMatchObject({
      expireAfterSeconds: 30 * 24 * 60 * 60,
    });
  });
});
