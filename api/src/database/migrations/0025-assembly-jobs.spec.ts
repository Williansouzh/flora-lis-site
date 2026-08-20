import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0025-assembly-jobs';

jest.setTimeout(60_000);

describe('0025-assembly-jobs', () => {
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

  it('não cria job retroativo e desliga a fila para quem não escolheu', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('orders').insertOne({
      tenantId,
      status: 'entregue',
      items: [{ productId: 'p1', name: 'Buquê', quantity: 1 }],
    });
    await connection.db!.collection('settings').insertMany([
      { tenantId },
      { tenantId: new Types.ObjectId(), assemblyQueueEnabled: true },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    expect(
      await connection.db!.collection('assemblyjobs').countDocuments({}),
    ).toBe(0);
    expect(
      await connection
        .db!.collection('settings')
        .countDocuments({ assemblyQueueEnabled: false }),
    ).toBe(1);
    // Loja que já tinha ligado não é revertida.
    expect(
      await connection
        .db!.collection('settings')
        .countDocuments({ assemblyQueueEnabled: true }),
    ).toBe(1);

    const jobs = connection.db!.collection('assemblyjobs');
    const orderId = new Types.ObjectId();
    await jobs.insertOne({ tenantId, orderId, orderItemIndex: 0 });
    await expect(
      jobs.insertOne({ tenantId, orderId, orderItemIndex: 0 }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
