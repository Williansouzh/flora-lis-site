import type { Migration } from './types';

/**
 * Índices das reservas de estoque. Sem backfill de propósito: pedido antigo
 * não ganha reserva retroativa, porque a saída dele já foi (ou não) registrada
 * no ledger — inventar hold agora só criaria saldo preso sem dono.
 */
const migration: Migration = {
  id: '0018-stock-reservations',
  description:
    'Cria os índices de unicidade, expiração e diagnóstico das reservas de estoque.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const reservations = db.collection('stockreservations');
    await reservations.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await reservations.createIndex({ tenantId: 1, ownerType: 1, ownerId: 1 });
    await reservations.createIndex({ tenantId: 1, state: 1, expiresAt: 1 });
    await reservations.createIndex({
      tenantId: 1,
      inventoryItemId: 1,
      locationId: 1,
      state: 1,
    });

    log('stockreservations: índices de reserva garantidos; nenhum backfill.');
  },
};

export default migration;
