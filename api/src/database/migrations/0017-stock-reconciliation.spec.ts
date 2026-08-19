import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection } from 'mongoose';
import migration from './0017-stock-reconciliation';

jest.setTimeout(60_000);

describe('0017-stock-reconciliation', () => {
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

  it('cria índices e retenção, e é reexecutável', async () => {
    const context = { connection, log: (): void => undefined };
    await migration.up(context);
    await migration.up(context);

    const runs = await connection
      .db!.collection('stockreconciliationruns')
      .indexes();
    const discrepancies = await connection
      .db!.collection('stockdiscrepancies')
      .indexes();

    expect(runs.map((index) => index.name)).toEqual(
      expect.arrayContaining([
        'tenantId_1_createdAt_-1',
        'tenantId_1_state_1_leaseUntil_1',
        'finishedAt_1',
      ]),
    );
    // Conferência é diagnóstico: expira sozinha em 90 dias.
    expect(runs.find((index) => index.name === 'finishedAt_1')).toMatchObject({
      expireAfterSeconds: 90 * 24 * 60 * 60,
    });
    expect(
      discrepancies.find((index) => index.name === 'createdAt_1'),
    ).toMatchObject({ expireAfterSeconds: 90 * 24 * 60 * 60 });
  });
});
