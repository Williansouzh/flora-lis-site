import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0033-light-procurement';

jest.setTimeout(60_000);

describe('0033-light-procurement', () => {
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

  it('preserva as compras existentes sem inventar conferência', async () => {
    const tenantId = new Types.ObjectId();
    await connection.db!.collection('purchaseorders').insertOne({
      tenantId,
      number: 'CP-ANTIGA',
      status: 'received',
      items: [{ productId: new Types.ObjectId(), orderedQuantity: 5, receivedQuantity: 5 }],
    });
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    expect(
      await connection.db!.collection('goodsreceipts').countDocuments({}),
    ).toBe(0);
    const purchase = await connection
      .db!.collection('purchaseorders')
      .findOne({ number: 'CP-ANTIGA' });
    expect(purchase?.status).toBe('received');
    expect(purchase?.items[0].receivedQuantity).toBe(5);
  });

  it('a mesma conferência não entra duas vezes na loja', async () => {
    await migration.up({ connection, log: (): void => undefined });
    const receipts = connection.db!.collection('goodsreceipts');
    const tenantId = new Types.ObjectId();
    const purchaseOrderId = new Types.ObjectId();
    await receipts.insertOne({ tenantId, purchaseOrderId, idempotencyKey: 'receipt-1' });

    await expect(
      receipts.insertOne({ tenantId, purchaseOrderId, idempotencyKey: 'receipt-1' }),
    ).rejects.toThrow(/duplicate key/i);

    // Outra loja pode usar a mesma chave.
    await receipts.insertOne({
      tenantId: new Types.ObjectId(),
      purchaseOrderId,
      idempotencyKey: 'receipt-1',
    });
  });
});
