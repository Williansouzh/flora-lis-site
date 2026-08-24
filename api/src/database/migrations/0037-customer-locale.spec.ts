import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection } from 'mongoose';
import migration from './0037-customer-locale';

jest.setTimeout(60_000);

describe('0037-customer-locale', () => {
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
    await connection.db!.collection('customers').deleteMany({});
  });

  const run = () => migration.up({ connection, log: () => undefined });

  it('marca os clientes existentes como SEM preferência', async () => {
    const customers = connection.db!.collection('customers');
    await customers.insertOne({ email: 'ana@loja.com', name: 'Ana' });

    await run();

    const customer = await customers.findOne({ email: 'ana@loja.com' });
    // null, e não 'pt-BR': "não escolheu" precisa ser distinguível de "escolheu".
    expect(customer?.locale).toBeNull();
    expect(customer?.name).toBe('Ana');
  });

  it('é idempotente e não sobrescreve escolha existente', async () => {
    const customers = connection.db!.collection('customers');
    await customers.insertOne({ email: 'bo@loja.com', locale: 'en-US' });

    await run();
    await run();

    const customer = await customers.findOne({ email: 'bo@loja.com' });
    expect(customer?.locale).toBe('en-US');
  });
});
