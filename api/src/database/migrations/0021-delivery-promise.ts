import type { Migration } from './types';

/**
 * Índices e retenção das promessas de entrega.
 *
 * Pedido antigo NÃO ganha promessa retroativa: a data, a janela e a taxa que
 * ele já congelou continuam sendo a leitura válida. Fabricar um documento de
 * cotação para o passado seria inventar uma promessa que a loja nunca fez.
 */
const migration: Migration = {
  id: '0021-delivery-promise',
  description:
    'Cria índices e TTL das promessas de entrega; nenhuma promessa retroativa.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const promises = db.collection('deliverypromises');
    await promises.createIndex({ tenantId: 1, state: 1, createdAt: -1 });
    await promises.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 24 * 60 * 60 },
    );

    const orders = db.collection('orders');
    await orders.createIndex({ tenantId: 1, promiseSnapshotVersion: 1 });

    log(
      'deliverypromises: índices e retenção de 24h garantidos; pedidos antigos seguem com a leitura adaptada.',
    );
  },
};

export default migration;
