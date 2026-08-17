import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0013-state-transition-kernel';

jest.setTimeout(60_000);

describe('0013-state-transition-kernel', () => {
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

  it('é reexecutável e aplica unicidade por tenant+agregado+chave', async () => {
    const context = { connection, log: (): void => undefined };
    await migration.up(context);
    await migration.up(context);
    const transitions = connection.db!.collection('statetransitions');
    const tenantA = new Types.ObjectId();
    const tenantB = new Types.ObjectId();
    const record = {
      aggregateType: 'order',
      aggregateId: 'order-1',
      idempotencyKey: 'command-1',
    };
    await transitions.insertOne({ tenantId: tenantA, ...record });
    await expect(
      transitions.insertOne({ tenantId: tenantA, ...record }),
    ).rejects.toMatchObject({ code: 11000 });
    await expect(
      transitions.insertOne({ tenantId: tenantB, ...record }),
    ).resolves.toBeDefined();
  });
});
