import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0024-fulfillment';

jest.setTimeout(60_000);

describe('0024-fulfillment', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const tenantId = new Types.ObjectId();

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await connection.db!.collection('orders').deleteMany({});
    await connection.db!.collection('fulfillments').deleteMany({});
  });

  const context = () => ({ connection, log: (): void => undefined });

  it('mapeia o status do pedido e não altera o Order', async () => {
    const entregue = new Types.ObjectId();
    const emEntrega = new Types.ObjectId();
    const balcao = new Types.ObjectId();
    await connection.db!.collection('orders').insertMany([
      {
        _id: entregue,
        tenantId,
        status: 'entregue',
        deliveryMethod: 'retirada',
        deliveryDate: '2026-08-01',
        deliveryFee: 0,
        origin: 'online',
        items: [{ productId: 'p1', name: 'Rosas', quantity: 2 }],
      },
      {
        _id: emEntrega,
        tenantId,
        status: 'em_entrega',
        deliveryMethod: 'entrega',
        deliveryTimeWindow: 'tarde',
        deliveryFee: 1500,
        origin: 'online',
        items: [],
      },
      { _id: balcao, tenantId, status: 'entregue', origin: 'pdv', items: [] },
    ]);

    await migration.up(context());
    await migration.up(context());

    const fulfillments = connection.db!.collection('fulfillments');
    expect(await fulfillments.countDocuments({})).toBe(2);
    expect(await fulfillments.findOne({ orderId: entregue })).toMatchObject({
      state: 'delivered',
      method: 'retirada',
      lines: [{ productId: 'p1', name: 'Rosas', quantity: 2 }],
    });
    expect(await fulfillments.findOne({ orderId: emEntrega })).toMatchObject({
      state: 'out_for_delivery',
      method: 'entrega',
      promise: expect.objectContaining({ window: 'tarde', fee: 1500 }),
    });
    // Venda de balcão não tem execução a acompanhar.
    expect(await fulfillments.findOne({ orderId: balcao })).toBeNull();

    const order = await connection
      .db!.collection('orders')
      .findOne({ _id: emEntrega });
    expect(order?.status).toBe('em_entrega');
  });

  it('aplica unicidade de execução por pedido', async () => {
    await migration.up(context());
    const fulfillments = connection.db!.collection('fulfillments');
    const orderId = new Types.ObjectId();

    await fulfillments.insertOne({ tenantId, orderId });
    await expect(
      fulfillments.insertOne({ tenantId, orderId }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
