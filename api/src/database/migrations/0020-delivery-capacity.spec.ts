import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0020-delivery-capacity';

jest.setTimeout(60_000);

describe('0020-delivery-capacity', () => {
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

  it('cria índices, não cria regra nenhuma e é reexecutável', async () => {
    const context = { connection, log: (): void => undefined };
    await migration.up(context);
    await migration.up(context);

    // Capacidade só passa a existir quando a loja cadastra a primeira regra.
    expect(
      await connection.db!.collection('deliverycapacityrules').countDocuments({}),
    ).toBe(0);

    const slots = connection.db!.collection('deliveryslots');
    const tenantA = new Types.ObjectId();
    const tenantB = new Types.ObjectId();
    const slot = { date: '2030-05-12', window: 'manha', zoneId: null };

    await slots.insertOne({ tenantId: tenantA, ...slot });
    await expect(
      slots.insertOne({ tenantId: tenantA, ...slot }),
    ).rejects.toMatchObject({ code: 11000 });
    await expect(
      slots.insertOne({ tenantId: tenantB, ...slot }),
    ).resolves.toBeDefined();
  });
});
