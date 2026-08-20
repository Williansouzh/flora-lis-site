import type { Migration } from './types';

/**
 * Índices das conferências de mercadoria. **Nenhum dado é criado.**
 *
 * A compra ao fornecedor já existia (módulo financeiro) com ciclo, itens e
 * recebimento parcial. O que faltava era o **fato** do recebimento — quem
 * recebeu, quando, a que custo e com qual movimento — e a chave que impede
 * dar entrada duas vezes. As compras já recebidas continuam como estão: seu
 * `receivedQuantity` permanece, e nenhuma conferência retroativa é inventada,
 * porque não há como saber quem conferiu o que já entrou.
 */
const migration: Migration = {
  id: '0033-light-procurement',
  description:
    'Cria os índices das conferências de mercadoria (recebimento idempotente das compras).',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const receipts = db.collection('goodsreceipts');
    // Reenviar a mesma conferência não dá entrada duas vezes.
    await receipts.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await receipts.createIndex({
      tenantId: 1,
      purchaseOrderId: 1,
      receivedAt: -1,
    });

    const purchases = await db.collection('purchaseorders').countDocuments({});
    log(
      `goodsreceipts: índices criados; ${purchases} compra(s) existente(s) preservada(s), nenhuma conferência retroativa criada.`,
    );
  },
};

export default migration;
