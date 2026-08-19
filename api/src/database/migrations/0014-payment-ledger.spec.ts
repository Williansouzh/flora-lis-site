import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0014-payment-ledger';

jest.setTimeout(60_000);

describe('0014-payment-ledger', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const tenantA = new Types.ObjectId();
  const tenantB = new Types.ObjectId();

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
    await connection.db!.collection('paymentintents').deleteMany({});
  });

  const context = () => ({ connection, log: (): void => undefined });

  it('importa somente pedidos com trilho comprovável e é reexecutável', async () => {
    const orders = connection.db!.collection('orders');
    const gateway = new Types.ObjectId();
    const offline = new Types.ObjectId();
    const balcao = new Types.ObjectId();
    const semInstrucao = new Types.ObjectId();
    await orders.insertMany([
      {
        _id: gateway,
        tenantId: tenantA,
        total: 15_000,
        origin: 'online',
        paymentStatus: 'approved',
        paymentRail: 'mercadopago',
        gatewayPaymentId: 'pay-1',
        createdAt: new Date('2026-08-01T10:00:00.000Z'),
      },
      {
        _id: offline,
        tenantId: tenantA,
        total: 8_000,
        origin: 'online',
        paymentStatus: 'pending',
        pixCode: '000201...',
      },
      {
        _id: balcao,
        tenantId: tenantA,
        total: 5_000,
        origin: 'pdv',
        paymentStatus: 'approved',
      },
      {
        _id: semInstrucao,
        tenantId: tenantB,
        total: 4_000,
        origin: 'online',
        paymentStatus: 'pending',
      },
    ]);

    await migration.up(context());
    await migration.up(context());

    const intents = connection.db!.collection('paymentintents');
    expect(await intents.countDocuments({})).toBe(2);

    const imported = await intents.findOne({ orderId: gateway.toString() });
    expect(imported).toMatchObject({
      tenantId: tenantA,
      status: 'paid',
      rail: 'mercadopago',
      providerPaymentId: 'pay-1',
      amount: 15_000,
      paidAmount: 15_000,
      legacyImported: true,
      idempotencyKey: `order:${gateway.toString()}`,
    });

    // Pix da loja sem gateway: trilho comprovável, cobrança ainda em aberto.
    expect(await intents.findOne({ orderId: offline.toString() })).toMatchObject({
      rail: 'pix_offline',
      status: 'pending',
      providerPaymentId: null,
      paidAmount: 0,
    });

    // Venda de balcão e pedido sem instrução ficam fora do ledger.
    expect(await intents.findOne({ orderId: balcao.toString() })).toBeNull();
    expect(
      await intents.findOne({ orderId: semInstrucao.toString() }),
    ).toBeNull();
  });

  it('não fabrica transaction nem refund e respeita refund <= paid', async () => {
    const orders = connection.db!.collection('orders');
    const refunded = new Types.ObjectId();
    await orders.insertOne({
      _id: refunded,
      tenantId: tenantA,
      total: 20_000,
      origin: 'online',
      paymentStatus: 'approved',
      paymentRail: 'mercadopago',
      gatewayPaymentId: 'pay-2',
      refundStatus: 'refunded',
      refundedAmount: 20_000,
      createdAt: new Date('2026-08-02T10:00:00.000Z'),
    });

    await migration.up(context());

    const intent = await connection
      .db!.collection('paymentintents')
      .findOne({ orderId: refunded.toString() });
    expect(intent).toMatchObject({
      status: 'refunded',
      paidAmount: 20_000,
      refundedAmount: 20_000,
    });
    expect(await connection.db!.collection('paymenttransactions').countDocuments({})).toBe(0);
    expect(await connection.db!.collection('refunds').countDocuments({})).toBe(0);
  });

  it('aplica unicidade por loja na chave de comando', async () => {
    await migration.up(context());
    const intents = connection.db!.collection('paymentintents');
    const record = { orderId: 'order-9', idempotencyKey: 'order:order-9' };

    await intents.insertOne({ tenantId: tenantA, ...record });
    await expect(
      intents.insertOne({ tenantId: tenantA, ...record }),
    ).rejects.toMatchObject({ code: 11000 });
    await expect(
      intents.insertOne({ tenantId: tenantB, ...record }),
    ).resolves.toBeDefined();
  });
});
