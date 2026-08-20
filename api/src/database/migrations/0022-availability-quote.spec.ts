import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection } from 'mongoose';
import migration from './0022-availability-quote';

jest.setTimeout(60_000);

describe('0022-availability-quote', () => {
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

  it('cria TTL de uma hora e o índice de lotes por validade', async () => {
    const context = { connection, log: (): void => undefined };
    await migration.up(context);
    await migration.up(context);

    const quotes = await connection
      .db!.collection('availabilityquotes')
      .indexes();
    expect(quotes.find((index) => index.name === 'expiresAt_1')).toMatchObject({
      expireAfterSeconds: 3600,
    });
    expect(
      await connection.db!.collection('availabilityquotes').countDocuments({}),
    ).toBe(0);

    const lots = await connection.db!.collection('stocklots').indexes();
    expect(lots.map((index) => index.name)).toContain(
      'tenantId_1_inventoryItemId_1_locationId_1_expiresAt_1_quantity_1',
    );
  });
});
