import type { Migration } from './types';

/**
 * Índices da substituição e o modo de consentimento dos pedidos existentes.
 *
 * Pedido antigo assume **`ask_me`**: ninguém autorizou troca alguma, e tratar
 * silêncio como permissão é exatamente o que D-015 proíbe. Composição sem
 * política continua exata na prática — sem alternativa cadastrada, não há o
 * que propor.
 */
const migration: Migration = {
  id: '0027-substitution-consent',
  description:
    'Cria índices de substituição e marca pedidos antigos como "perguntar antes".',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const policies = db.collection('substitutionpolicies');
    await policies.createIndex(
      { tenantId: 1, version: 1 },
      { unique: true, name: 'tenantId_1_version_1' },
    );

    const proposals = db.collection('substitutionproposals');
    await proposals.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await proposals.createIndex({ tenantId: 1, orderId: 1, createdAt: 1 });
    await proposals.createIndex({ tenantId: 1, state: 1, expiresAt: 1 });

    const orders = db.collection('orders');
    const result = await orders.updateMany(
      { substitutionMode: { $exists: false } },
      { $set: { substitutionMode: 'ask_me' } },
    );

    log(
      `substitutionproposals: índices garantidos; ${result.modifiedCount} pedido(s) assumiram "perguntar antes".`,
    );
  },
};

export default migration;
