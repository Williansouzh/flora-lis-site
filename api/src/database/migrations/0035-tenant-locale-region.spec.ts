import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection } from 'mongoose';
import migration from './0035-tenant-locale-region';

jest.setTimeout(60_000);

describe('0035-tenant-locale-region', () => {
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
    await connection.db!.collection('tenants').deleteMany({});
  });

  const run = (): Promise<void> =>
    migration.up({ connection, log: (): void => undefined });

  it('preenche os valores que o código já assumia, sem mudar comportamento', async () => {
    const tenants = connection.db!.collection('tenants');
    await tenants.insertOne({ slug: 'flora-lis', name: 'Flora & Lis', plan: 'pro' });

    await run();

    const tenant = await tenants.findOne({ slug: 'flora-lis' });
    expect(tenant).toMatchObject({
      region: 'BR',
      currency: 'BRL',
      timeZone: 'America/Sao_Paulo',
      defaultLocale: 'pt-BR',
      supportedLocales: ['pt-BR'],
    });
    // Nada mais foi tocado.
    expect(tenant?.plan).toBe('pro');
  });

  it('é idempotente e não sobrescreve escolha do lojista', async () => {
    const tenants = connection.db!.collection('tenants');
    await tenants.insertOne({
      slug: 'flor-de-lisboa',
      name: 'Flor de Lisboa',
      region: 'PT',
      currency: 'EUR',
      timeZone: 'Europe/Lisbon',
      defaultLocale: 'pt-BR',
      supportedLocales: ['pt-BR', 'en-US'],
    });

    await run();
    await run();

    const tenant = await tenants.findOne({ slug: 'flor-de-lisboa' });
    expect(tenant).toMatchObject({
      region: 'PT',
      currency: 'EUR',
      timeZone: 'Europe/Lisbon',
      supportedLocales: ['pt-BR', 'en-US'],
    });
  });

  it('preenche apenas os campos ausentes de um tenant parcialmente configurado', async () => {
    const tenants = connection.db!.collection('tenants');
    await tenants.insertOne({ slug: 'meia-config', currency: 'USD' });

    await run();

    const tenant = await tenants.findOne({ slug: 'meia-config' });
    expect(tenant?.currency).toBe('USD'); // preservado
    expect(tenant?.region).toBe('BR'); // preenchido
    expect(tenant?.timeZone).toBe('America/Sao_Paulo');
  });

  it('cria o índice de região', async () => {
    await run();
    const indexes = await connection.db!.collection('tenants').indexes();
    expect(indexes.some((i) => i.key.region === 1)).toBe(true);
  });
});
