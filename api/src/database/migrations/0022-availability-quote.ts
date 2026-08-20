import type { Migration } from './types';

/**
 * Índices e retenção das cotações de disponibilidade.
 *
 * Nenhum backfill: cotação é leitura registrada, e leitura do passado não
 * precisa existir. Variant sem composição continua sendo avaliada pelo item de
 * estoque vinculado, que já existe desde o incremento 002.
 */
const migration: Migration = {
  id: '0022-availability-quote',
  description:
    'Cria índices e TTL das cotações de disponibilidade material.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const quotes = db.collection('availabilityquotes');
    await quotes.createIndex({ tenantId: 1, variantId: 1, createdAt: -1 });
    await quotes.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

    // Consulta do planner: lotes válidos de um item por data de validade.
    const lots = db.collection('stocklots');
    await lots.createIndex({
      tenantId: 1,
      inventoryItemId: 1,
      locationId: 1,
      expiresAt: 1,
      quantity: 1,
    });

    log(
      'availabilityquotes: índices e retenção de 1h garantidos; nenhuma cotação retroativa.',
    );
  },
};

export default migration;
