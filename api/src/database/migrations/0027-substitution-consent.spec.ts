import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0027-substitution-consent';

jest.setTimeout(60_000);

describe('0027-substitution-consent', () => {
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

  it('pedido antigo assume "perguntar antes" e escolha existente é respeitada', async () => {
    const tenantId = new Types.ObjectId();
    const antigo = new Types.ObjectId();
    const escolhido = new Types.ObjectId();
    await connection.db!.collection('orders').insertMany([
      { _id: antigo, tenantId, status: 'entregue' },
      { _id: escolhido, tenantId, substitutionMode: 'preapproved' },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const orders = connection.db!.collection('orders');
    // Silêncio não é permissão: quem não escolheu vira "pergunte antes".
    expect(await orders.findOne({ _id: antigo })).toMatchObject({
      substitutionMode: 'ask_me',
    });
    expect(await orders.findOne({ _id: escolhido })).toMatchObject({
      substitutionMode: 'preapproved',
    });

    const proposals = connection.db!.collection('substitutionproposals');
    const record = { idempotencyKey: 'proposta-1' };
    await proposals.insertOne({ tenantId, ...record });
    await expect(
      proposals.insertOne({ tenantId, ...record }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
