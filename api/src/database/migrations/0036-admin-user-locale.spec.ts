import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection } from 'mongoose';
import migration from './0036-admin-user-locale';

jest.setTimeout(60_000);

describe('0036-admin-user-locale', () => {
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

  afterEach(async () => {
    await connection.db!.collection('adminusers').deleteMany({});
  });

  const run = () => migration.up({ connection, log: () => undefined });

  it('marca os usuários existentes como SEM preferência', async () => {
    const users = connection.db!.collection('adminusers');
    await users.insertOne({ email: 'ana@loja.com', role: 'master' });

    await run();

    const user = await users.findOne({ email: 'ana@loja.com' });
    // null, e não 'pt-BR': "não escolheu" precisa ser distinguível de "escolheu".
    expect(user?.locale).toBeNull();
    expect(user?.role).toBe('master');
  });

  it('é idempotente e não sobrescreve escolha existente', async () => {
    const users = connection.db!.collection('adminusers');
    await users.insertOne({ email: 'bo@loja.com', locale: 'en-US' });

    await run();
    await run();

    const user = await users.findOne({ email: 'bo@loja.com' });
    expect(user?.locale).toBe('en-US');
  });
});
