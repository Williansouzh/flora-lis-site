import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, Types, createConnection } from 'mongoose';
import { runWithTenant } from 'src/common/tenant-context';
import { PaymentIntentsRepository } from './payment-intents.repository';
import { PaymentTransactionsRepository } from './payment-transactions.repository';
import { RefundsRepository } from './refunds.repository';
import {
  PaymentIntent,
  PaymentIntentSchema,
} from './schemas/payment-intent.schema';
import {
  PaymentTransaction,
  PaymentTransactionSchema,
} from './schemas/payment-transaction.schema';
import { Refund, RefundSchema } from './schemas/refund.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

jest.setTimeout(60_000);

const TENANT_A = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
});
const TENANT_B = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439012',
  slug: 'b',
  name: 'Loja B',
  plan: 'pro',
});

describe('Ledger financeiro — repositories', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let intents: PaymentIntentsRepository;
  let transactions: PaymentTransactionsRepository;
  let refunds: RefundsRepository;
  let intentModel: Model<PaymentIntent>;
  let transactionModel: Model<PaymentTransaction>;
  let refundModel: Model<Refund>;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await createConnection(mongod.getUri()).asPromise();
    intentModel = connection.model(
      PaymentIntent.name,
      PaymentIntentSchema,
    ) as unknown as Model<PaymentIntent>;
    transactionModel = connection.model(
      PaymentTransaction.name,
      PaymentTransactionSchema,
    ) as unknown as Model<PaymentTransaction>;
    refundModel = connection.model(
      Refund.name,
      RefundSchema,
    ) as unknown as Model<Refund>;
    await Promise.all([
      intentModel.init(),
      transactionModel.init(),
      refundModel.init(),
    ]);
    intents = new PaymentIntentsRepository(intentModel as never);
    transactions = new PaymentTransactionsRepository(transactionModel as never);
    refunds = new RefundsRepository(refundModel as never);
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      intentModel.collection.deleteMany({}),
      transactionModel.collection.deleteMany({}),
      refundModel.collection.deleteMany({}),
    ]);
  });

  function open(orderId: string, amount = 10_000) {
    return intents.open({
      orderId,
      idempotencyKey: `order:${orderId}`,
      amount,
      currency: 'BRL',
    });
  }

  it('abre uma intenção por pedido e isola lojas distintas', async () => {
    const first = await runWithTenant(TENANT_A, () => open('order-1'));
    const replay = await runWithTenant(TENANT_A, () => open('order-1'));
    const other = await runWithTenant(TENANT_B, () => open('order-1'));

    expect(first.created).toBe(true);
    expect(replay.created).toBe(false);
    expect(String(replay.intent._id)).toBe(String(first.intent._id));
    expect(other.created).toBe(true);
    expect(String(other.intent._id)).not.toBe(String(first.intent._id));

    const visible = await runWithTenant(TENANT_A, () =>
      intentModel.find({}).lean().exec(),
    );
    expect(visible).toHaveLength(1);
  });

  it('não sobrescreve estado terminal e soma somente cobrança confirmada', async () => {
    await runWithTenant(TENANT_A, async () => {
      const { intent } = await open('order-2');
      const id = String(intent._id);

      const paid = await intents.addPaidAmount(id, 10_000, new Date());
      expect(paid?.status).toBe('paid');
      expect(paid?.paidAmount).toBe(10_000);

      // Recusa atrasada não pode derrubar um pagamento já confirmado.
      expect(await intents.markTerminal(id, 'failed')).toBeNull();
      const current = await intents.findById(id);
      expect(current?.status).toBe('paid');
    });
  });

  it('recusa devolução acima do valor pago, mesmo concorrente', async () => {
    await runWithTenant(TENANT_A, async () => {
      const { intent } = await open('order-3');
      const id = String(intent._id);
      await intents.addPaidAmount(id, 10_000, new Date());

      const [first, second] = await Promise.all([
        intents.addRefundedAmount(id, 6_000),
        intents.addRefundedAmount(id, 6_000),
      ]);
      const accepted = [first, second].filter(Boolean);
      expect(accepted).toHaveLength(1);
      expect(accepted[0]?.refundedAmount).toBe(6_000);

      expect(await intents.markRefunded(id)).toBeNull();
      await intents.addRefundedAmount(id, 4_000);
      const closed = await intents.markRefunded(id);
      expect(closed?.status).toBe('refunded');
    });
  });

  it('conta a entrega repetida do mesmo evento uma única vez', async () => {
    await runWithTenant(TENANT_A, async () => {
      const { intent } = await open('order-4');
      const input = {
        intentId: String(intent._id),
        orderId: 'order-4',
        idempotencyKey: 'webhook:pay-1:paid',
        status: 'paid' as const,
        source: 'webhook' as const,
        rail: 'mercadopago' as const,
        providerPaymentId: 'pay-1',
        providerStatus: 'approved',
        actorType: 'integration' as const,
        actorId: '',
        externalId: null,
        evidence: null,
        amount: 10_000,
        currency: 'BRL',
        observedAt: new Date(),
      };

      const first = await transactions.record(input);
      const replay = await transactions.record(input);

      expect(first.created).toBe(true);
      expect(replay.created).toBe(false);
      expect(await transactions.sumPaidByIntent(String(intent._id))).toBe(10_000);
    });
  });

  it('conclui e recusa devoluções sem reabrir um desfecho já registrado', async () => {
    await runWithTenant(TENANT_A, async () => {
      const { intent } = await open('order-5');
      const request = {
        intentId: String(intent._id),
        orderId: 'order-5',
        idempotencyKey: 'order-cancel:order-5:1',
        scope: 'full' as const,
        method: 'gateway' as const,
        amount: 10_000,
        currency: 'BRL',
        actorType: 'user' as const,
        actorId: 'user-1',
        reason: 'Cancelamento do pedido.',
      };

      const { refund, created } = await refunds.request(request);
      expect(created).toBe(true);
      expect((await refunds.request(request)).created).toBe(false);

      const completed = await refunds.complete(String(refund._id), 'refund-1');
      expect(completed?.status).toBe('completed');
      expect(await refunds.fail(String(refund._id), 'tarde demais')).toBeNull();
      expect(await refunds.findByOrder('order-5')).toHaveLength(1);
    });
  });

  it('lista apenas Pix da loja pendente dentro da janela de cobrança', async () => {
    await runWithTenant(TENANT_A, async () => {
      const now = Date.now();
      const at = (hoursAgo: number) =>
        new Date(now - hoursAgo * 60 * 60 * 1000);
      await intentModel.collection.insertMany([
        { tenantId: new Types.ObjectId(TENANT_A.tenantId), orderId: 'na-janela', idempotencyKey: 'order:na-janela', rail: 'pix_offline', status: 'pending', createdAt: at(72) },
        { tenantId: new Types.ObjectId(TENANT_A.tenantId), orderId: 'recente', idempotencyKey: 'order:recente', rail: 'pix_offline', status: 'pending', createdAt: at(1) },
        { tenantId: new Types.ObjectId(TENANT_A.tenantId), orderId: 'antigo', idempotencyKey: 'order:antigo', rail: 'pix_offline', status: 'pending', createdAt: at(24 * 30) },
        { tenantId: new Types.ObjectId(TENANT_A.tenantId), orderId: 'gateway', idempotencyKey: 'order:gateway', rail: 'mercadopago', status: 'pending', createdAt: at(72) },
        { tenantId: new Types.ObjectId(TENANT_A.tenantId), orderId: 'pago', idempotencyKey: 'order:pago', rail: 'pix_offline', status: 'paid', createdAt: at(72) },
      ]);

      const due = await intents.findAwaitingManualConfirmation(
        at(24 * 7),
        at(48),
        50,
      );

      expect(due.map((intent) => intent.orderId)).toEqual(['na-janela']);
    });
  });
});
