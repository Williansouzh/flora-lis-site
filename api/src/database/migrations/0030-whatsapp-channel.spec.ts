import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0030-whatsapp-channel';

jest.setTimeout(60_000);

describe('0030-whatsapp-channel', () => {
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

  it('cria os índices e não ativa nenhuma loja', async () => {
    await connection.db!.collection('tenants').insertOne({
      _id: new Types.ObjectId(),
      slug: 'flora-lis',
    });
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const names = async (collection: string) =>
      (await connection.db!.collection(collection).indexes()).map(
        (index) => index.name,
      );
    expect(await names('whatsappconfigs')).toEqual(
      expect.arrayContaining(['tenantId_1', 'phoneNumberId_1']),
    );
    expect(await names('conversationrefs')).toContain(
      'tenantId_1_channel_1_externalId_1',
    );
    expect(await names('channelidentities')).toContain(
      'identity_tenantId_1_channel_1_externalId_1',
    );

    // Nenhuma configuração é criada: o canal é opt-in.
    expect(
      await connection.db!.collection('whatsappconfigs').countDocuments({}),
    ).toBe(0);
  });

  it('o mesmo número não pode atender duas lojas', async () => {
    await migration.up({ connection, log: (): void => undefined });
    const configs = connection.db!.collection('whatsappconfigs');
    await configs.insertOne({
      tenantId: new Types.ObjectId(),
      phoneNumberId: '5511999999999',
      active: true,
    });

    await expect(
      configs.insertOne({
        tenantId: new Types.ObjectId(),
        phoneNumberId: '5511999999999',
        active: true,
      }),
    ).rejects.toThrow(/duplicate key/i);

    // Lojas ainda sem número não disputam o índice.
    await configs.insertOne({ tenantId: new Types.ObjectId(), phoneNumberId: null });
    await configs.insertOne({ tenantId: new Types.ObjectId(), phoneNumberId: null });
  });
});
