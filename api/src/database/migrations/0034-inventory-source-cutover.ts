import type { Migration } from './types';

/**
 * Prepara o cutover da fonte de verdade do estoque — **sem trocar ninguém**.
 *
 * Toda loja passa a declarar explicitamente `product`: o campo legado continua
 * mandando, e nada muda de comportamento ao aplicar isto. A troca para
 * `balance` é decisão por loja, feita pela rota do kill switch, e só é aceita
 * quando a conferência de estoque não acusa divergência com o campo legado.
 *
 * A remoção física de `Product.stock` **não acontece aqui**: enquanto vitrine,
 * feeds, PDV e painel lerem o campo, apagá-lo seria trocar a fonte e derrubar
 * os consumidores no mesmo deploy.
 */
const migration: Migration = {
  id: '0034-inventory-source-cutover',
  description:
    'Declara Product.stock como fonte de verdade em todas as lojas (kill switch do cutover, sem trocar ninguém).',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const settings = db.collection('settings');
    const result = await settings.updateMany(
      { inventorySourceOfTruth: { $exists: false } },
      { $set: { inventorySourceOfTruth: 'product' } },
    );

    const switched = await settings.countDocuments({
      inventorySourceOfTruth: 'balance',
    });
    log(
      `${result.modifiedCount} loja(s) declarada(s) em "product"; ${switched} já em "balance" (preservada(s)). Nenhuma troca automática.`,
    );
  },
};

export default migration;
