import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0032-operational-analytics';

jest.setTimeout(60_000);

describe('0032-operational-analytics', () => {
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

  it('cria os índices sem calcular nenhuma série', async () => {
    await connection.db!.collection('orders').insertOne({
      tenantId: new Types.ObjectId(),
      total: 15000,
      status: 'entregue',
      createdAt: new Date(),
    });
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const names = (
      await connection.db!.collection('operationaldaily').indexes()
    ).map((index) => index.name);
    expect(names).toContain('tenantId_1_metric_1_date_1_dimension_1');
    expect(
      await connection.db!.collection('operationaldaily').countDocuments({}),
    ).toBe(0);
  });

  it('o mesmo evento não é projetado duas vezes', async () => {
    await migration.up({ connection, log: (): void => undefined });
    const cursors = connection.db!.collection('projectioncursors');
    const tenantId = new Types.ObjectId();
    await cursors.insertOne({ tenantId, eventId: 'waste.recorded:job-1' });

    await expect(
      cursors.insertOne({ tenantId, eventId: 'waste.recorded:job-1' }),
    ).rejects.toThrow(/duplicate key/i);

    // Outra loja pode ter um evento com a mesma chave.
    await cursors.insertOne({
      tenantId: new Types.ObjectId(),
      eventId: 'waste.recorded:job-1',
    });

    const ttl = (await cursors.indexes()).find(
      (index) => index.expireAfterSeconds !== undefined,
    );
    expect(ttl?.expireAfterSeconds).toBe(30 * 24 * 60 * 60);
  });
});
