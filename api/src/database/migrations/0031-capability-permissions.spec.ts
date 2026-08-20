import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0031-capability-permissions';

jest.setTimeout(60_000);

describe('0031-capability-permissions', () => {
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

  it('não concede nem revoga nada para quem já existe', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('adminusers').insertMany([
      { _id: new Types.ObjectId(), tenantId, email: 'dona@loja.test', role: 'master' },
      { _id: new Types.ObjectId(), tenantId, email: 'gerente@loja.test', role: 'gerente' },
      { _id: new Types.ObjectId(), tenantId, email: 'caixa@loja.test', role: 'caixa' },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    // O padrão por papel é código: o banco continua sem concessão nenhuma.
    expect(
      await connection.db!.collection('permissiongrants').countDocuments({}),
    ).toBe(0);
  });

  it('uma decisão por usuário e capability', async () => {
    await migration.up({ connection, log: (): void => undefined });
    const grants = connection.db!.collection('permissiongrants');
    const tenantId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    await grants.insertOne({
      tenantId,
      userId,
      capability: 'orders.refund',
      effect: 'deny',
    });

    await expect(
      grants.insertOne({
        tenantId,
        userId,
        capability: 'orders.refund',
        effect: 'allow',
      }),
    ).rejects.toThrow(/duplicate key/i);

    // Outra capability do mesmo usuário e a mesma capability de outro usuário
    // continuam cabendo.
    await grants.insertOne({
      tenantId,
      userId,
      capability: 'inventory.reconcile',
      effect: 'deny',
    });
    await grants.insertOne({
      tenantId,
      userId: new Types.ObjectId(),
      capability: 'orders.refund',
      effect: 'deny',
    });
  });
});
