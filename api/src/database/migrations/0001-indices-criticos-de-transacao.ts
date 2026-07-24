import type { Migration } from './types';

/**
 * Garante explicitamente os índices dos quais a integridade transacional do P0
 * depende (idempotência de checkout, inbox de webhook, outbox e ledger).
 *
 * O Mongoose cria estes índices via autoIndex no boot, mas o deploy não deve
 * depender de um efeito colateral silencioso do runtime: se a criação falhar
 * (ex.: dados legados violando a unicidade), tem que falhar AQUI, na etapa de
 * migração, antes de a nova versão receber tráfego. As especificações espelham
 * os schemas — qualquer divergência futura fará `createIndex` conflitar em vez
 * de coexistirem dois índices diferentes.
 */
const migration: Migration = {
  id: '0001-indices-criticos-de-transacao',
  description:
    'Índices únicos/parciais de idempotência, inbox, outbox, ledger e ' +
    'recuperação de pagamento exigidos pelo P0.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const orders = db.collection('orders');
    await orders.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: 'string' } },
      },
    );
    await orders.createIndex({ tenantId: 1, createdAt: -1 });
    await orders.createIndex({ tenantId: 1, status: 1, createdAt: -1 });
    await orders.createIndex({
      tenantId: 1,
      paymentStatus: 1,
      paymentLastCheckedAt: 1,
    });
    await orders.createIndex({
      tenantId: 1,
      paymentInitializationStatus: 1,
      paymentInitializationNextAttemptAt: 1,
      paymentInitializationLeaseUntil: 1,
    });
    await orders.createIndex({
      tenantId: 1,
      refundStatus: 1,
      refundNextAttemptAt: 1,
      refundLeaseUntil: 1,
    });
    log('orders: índices de idempotência, listagem e recuperação garantidos.');

    const inbox = db.collection('paymentwebhookevents');
    await inbox.createIndex(
      { tenantId: 1, providerPaymentId: 1 },
      { unique: true },
    );
    await inbox.createIndex({
      tenantId: 1,
      state: 1,
      nextAttemptAt: 1,
      leaseUntil: 1,
    });
    log('paymentwebhookevents: índice único da inbox garantido.');

    const outbox = db.collection('outboxevents');
    await outbox.createIndex(
      { tenantId: 1, deduplicationKey: 1 },
      { unique: true },
    );
    await outbox.createIndex({
      tenantId: 1,
      state: 1,
      nextAttemptAt: 1,
      leaseUntil: 1,
    });
    await outbox.createIndex(
      { processedAt: 1 },
      {
        expireAfterSeconds: 30 * 24 * 60 * 60,
        partialFilterExpression: { processedAt: { $type: 'date' } },
      },
    );
    log('outboxevents: índices de deduplicação, worker e TTL garantidos.');

    await db.collection('stockmovements').createIndex(
      { tenantId: 1, sourceKey: 1 },
      {
        unique: true,
        partialFilterExpression: { sourceKey: { $type: 'string' } },
      },
    );
    log('stockmovements: chave de origem única do ledger garantida.');
  },
};

export default migration;
