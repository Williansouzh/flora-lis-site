import type { Migration } from './types';

/**
 * Índices e retenção da trilha de checkout, e a flag do workflow estrito.
 *
 * A flag nasce **desligada** em todas as lojas: o caminho legado continua
 * valendo e a migração é por loja, quando a vitrine já enviar as cotações.
 * Desligar a flag é o rollback — nenhum dado precisa ser desfeito.
 */
const migration: Migration = {
  id: '0023-checkout-workflow',
  description:
    'Cria índices da trilha de checkout e desliga o workflow estrito em todas as lojas.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const attempts = db.collection('checkoutattempts');
    await attempts.createIndex({ tenantId: 1, idempotencyKey: 1 });
    await attempts.createIndex({ tenantId: 1, state: 1, createdAt: -1 });
    await attempts.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 30 * 24 * 60 * 60 },
    );

    const settings = db.collection('settings');
    const result = await settings.updateMany(
      { checkoutStrictWorkflow: { $exists: false } },
      { $set: { checkoutStrictWorkflow: false } },
    );

    log(
      `checkoutattempts: índices e retenção de 30 dias garantidos; ${result.modifiedCount} loja(s) com workflow estrito desligado.`,
    );
  },
};

export default migration;
