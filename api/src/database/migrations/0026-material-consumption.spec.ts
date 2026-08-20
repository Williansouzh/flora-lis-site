import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0026-material-consumption';

jest.setTimeout(60_000);

describe('0026-material-consumption', () => {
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

  it('não reescreve perda antiga e aplica unicidade do fato', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('stockmovements').insertOne({
      tenantId,
      type: 'perda',
      delta: -3,
      inventoryItemId: null,
      note: 'Quebra',
    });
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    // Perda velha continua sem job, sem causa e sem custo — e sem invenção.
    const legacy = await connection
      .db!.collection('stockmovements')
      .findOne({ type: 'perda' });
    expect(legacy).toMatchObject({ note: 'Quebra' });
    expect(legacy?.reason).toBeUndefined();
    expect(
      await connection.db!.collection('wasterecords').countDocuments({}),
    ).toBe(0);

    const consumptions = connection.db!.collection('materialconsumptions');
    const record = { idempotencyKey: 'assembly:job-1:consume:0' };
    await consumptions.insertOne({ tenantId, ...record });
    await expect(
      consumptions.insertOne({ tenantId, ...record }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
