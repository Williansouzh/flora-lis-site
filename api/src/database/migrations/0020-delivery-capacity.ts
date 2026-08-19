import type { Migration } from './types';

/**
 * Índices da capacidade de entrega.
 *
 * Nenhuma regra é criada: **ausência de regra já significa ilimitado**, que é
 * exatamente o comportamento anterior. Escrever uma regra "unlimited" por dia
 * da semana, janela e loja seria encher o banco de linhas que dizem
 * "continue como estava" — e ainda dar a impressão de que o controle está
 * ligado quando não está.
 */
const migration: Migration = {
  id: '0020-delivery-capacity',
  description:
    'Cria os índices de regras, slots e reservas de entrega; nenhuma regra é criada.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const rules = db.collection('deliverycapacityrules');
    await rules.createIndex({ tenantId: 1, kind: 1, date: 1, isActive: 1 });
    await rules.createIndex({ tenantId: 1, kind: 1, weekday: 1, isActive: 1 });

    const slots = db.collection('deliveryslots');
    await slots.createIndex(
      { tenantId: 1, date: 1, window: 1, zoneId: 1 },
      { unique: true, name: 'tenantId_1_date_1_window_1_zoneId_1' },
    );
    await slots.createIndex({ tenantId: 1, date: 1 });

    const reservations = db.collection('slotreservations');
    await reservations.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await reservations.createIndex({ tenantId: 1, orderId: 1 });
    await reservations.createIndex({ tenantId: 1, slotId: 1, state: 1 });

    log(
      'deliverycapacityrules/deliveryslots/slotreservations: índices garantidos; capacidade segue ilimitada até a primeira regra.',
    );
  },
};

export default migration;
