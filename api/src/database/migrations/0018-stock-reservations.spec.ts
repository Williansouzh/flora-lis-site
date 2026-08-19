import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0018-stock-reservations';

jest.setTimeout(60_000);

describe('0018-stock-reservations', () => {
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

  it('aplica unicidade por loja e comando, sem criar reserva nenhuma', async () => {
    const context = { connection, log: (): void => undefined };
    await migration.up(context);
    await migration.up(context);

    const reservations = connection.db!.collection('stockreservations');
    const tenantA = new Types.ObjectId();
    const tenantB = new Types.ObjectId();
    const record = { idempotencyKey: 'order:order-1:reservation:0' };

    await reservations.insertOne({ tenantId: tenantA, ...record });
    await expect(
      reservations.insertOne({ tenantId: tenantA, ...record }),
    ).rejects.toMatchObject({ code: 11000 });
    await expect(
      reservations.insertOne({ tenantId: tenantB, ...record }),
    ).resolves.toBeDefined();
  });
});
