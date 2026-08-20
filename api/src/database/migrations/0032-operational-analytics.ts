import type { Migration } from './types';

/**
 * Índices das projections operacionais. **Nenhum número é calculado aqui.**
 *
 * O backfill que o incremento pede vive no serviço (`POST /analytics/rebuild`),
 * e não nesta migração, por um motivo específico: recalcular aqui exigiria
 * reescrever cada fórmula em SQL cru de migração, e duas definições da mesma
 * métrica é exatamente como um painel passa a discordar de si mesmo. O mesmo
 * código que consome o evento é o que reconstrói o dia.
 *
 * Consequência: ao aplicar isto, as séries começam vazias. Quem quiser
 * histórico roda a reconstrução (até 90 dias) depois do deploy; as métricas
 * sem fato datado confiável começam na data de ativação, como previsto.
 */
const migration: Migration = {
  id: '0032-operational-analytics',
  description:
    'Cria os índices das projections operacionais diárias e do cursor de eventos projetados.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const daily = db.collection('operationaldaily');
    await daily.createIndex(
      { tenantId: 1, metric: 1, date: 1, dimension: 1 },
      { unique: true, name: 'tenantId_1_metric_1_date_1_dimension_1' },
    );

    const cursors = db.collection('projectioncursors');
    await cursors.createIndex(
      { tenantId: 1, eventId: 1 },
      { unique: true, name: 'tenantId_1_eventId_1' },
    );
    // Mesma retenção da outbox: passado isso nada é reentregue.
    await cursors.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 30 * 24 * 60 * 60 },
    );

    log(
      'Projections operacionais: índices criados; nenhuma série calculada (use POST /analytics/rebuild para o histórico).',
    );
  },
};

export default migration;
