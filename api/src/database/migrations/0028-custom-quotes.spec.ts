import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0028-custom-quotes';

jest.setTimeout(60_000);

describe('0028-custom-quotes', () => {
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

  it('importa só quem tem preço e preserva o status original', async () => {
    const tenantId = new Types.ObjectId();
    const aprovado = new Types.ObjectId();
    const semPreco = new Types.ObjectId();
    await connection.db!.collection('custom_order_requests').insertMany([
      { _id: aprovado, tenantId, status: 'approved', quotedPrice: 25000 },
      { _id: semPreco, tenantId, status: 'pending', quotedPrice: null },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const quotes = connection.db!.collection('customquotes');
    expect(await quotes.countDocuments({})).toBe(1);
    expect(await quotes.findOne({ requestId: aprovado })).toMatchObject({
      version: 1,
      total: 25000,
      state: 'accepted',
      responseTokenHash: '',
    });
    // Solicitação sem preço não vira orçamento vazio.
    expect(await quotes.findOne({ requestId: semPreco })).toBeNull();

    // O status da solicitação continua sendo o que era.
    const request = await connection
      .db!.collection('custom_order_requests')
      .findOne({ _id: aprovado });
    expect(request?.status).toBe('approved');
  });

  it('um orçamento gera um pedido só', async () => {
    const tenantId = new Types.ObjectId();
    const orderId = new Types.ObjectId();
    await migration.up({ connection, log: (): void => undefined });
    const quotes = connection.db!.collection('customquotes');

    await quotes.insertOne({
      tenantId,
      requestId: new Types.ObjectId(),
      version: 1,
      convertedOrderId: orderId,
    });
    await expect(
      quotes.insertOne({
        tenantId,
        requestId: new Types.ObjectId(),
        version: 1,
        convertedOrderId: orderId,
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
