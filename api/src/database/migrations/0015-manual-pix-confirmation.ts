import type { Migration } from './types';

/**
 * Prepara a confirmação manual de PIX (D-010) sem tocar em estado financeiro.
 *
 * Nenhum status é alterado automaticamente: um pedido com BR Code emitido
 * continua pendente até uma pessoa autorizada confirmar o recebimento. A
 * migration só cria o índice da fila de confirmação e registra, no log do
 * deploy, quantas cobranças da própria loja estão nessa condição.
 */
const migration: Migration = {
  id: '0015-manual-pix-confirmation',
  description:
    'Cria o índice da fila de confirmação manual e classifica os intents pix_offline pendentes.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const intents = db.collection('paymentintents');
    await intents.createIndex({ tenantId: 1, rail: 1, status: 1, createdAt: 1 });

    const awaiting = await intents.countDocuments({
      rail: 'pix_offline',
      status: { $in: ['requires_action', 'pending'] },
    });
    const settled = await intents.countDocuments({
      rail: 'pix_offline',
      status: { $in: ['paid', 'refunded'] },
    });

    log(
      `paymentintents: ${awaiting} cobrança(s) pix_offline aguardando confirmação manual; ` +
        `${settled} já liquidada(s). Nenhum status foi alterado.`,
    );
  },
};

export default migration;
