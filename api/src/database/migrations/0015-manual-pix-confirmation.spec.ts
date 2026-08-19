import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0015-manual-pix-confirmation';

jest.setTimeout(60_000);

describe('0015-manual-pix-confirmation', () => {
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

  it('cria a fila de confirmação e não altera nenhum status', async () => {
    const intents = connection.db!.collection('paymentintents');
    const tenantId = new Types.ObjectId();
    await intents.insertMany([
      { tenantId, orderId: 'o1', rail: 'pix_offline', status: 'pending' },
      { tenantId, orderId: 'o2', rail: 'pix_offline', status: 'paid' },
      { tenantId, orderId: 'o3', rail: 'mercadopago', status: 'pending' },
    ]);
    const messages: string[] = [];
    const context = { connection, log: (m: string) => messages.push(m) };

    await migration.up(context);
    await migration.up(context);

    const names = (await intents.indexes()).map((index) => index.name);
    expect(names).toContain('tenantId_1_rail_1_status_1_createdAt_1');
    expect(messages[0]).toContain('1 cobrança(s) pix_offline aguardando');
    expect(
      await intents.countDocuments({ status: 'pending' }),
    ).toBe(2);
    expect(await intents.countDocuments({ status: 'paid' })).toBe(1);
  });
});
