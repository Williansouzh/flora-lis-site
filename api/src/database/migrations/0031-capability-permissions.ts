import type { Migration } from './types';

/**
 * Índices das concessões de permissão. **Nenhuma concessão é criada.**
 *
 * O conjunto padrão de cada papel vive no código (`capabilities.ts`), e não
 * como linhas no banco: ele é a *definição* do papel. Materializá-lo aqui
 * congelaria o acesso de hoje em dados que nenhuma versão futura conseguiria
 * corrigir — e o backfill que o incremento pede é exatamente esse mapeamento,
 * que a matriz padrão já entrega sem escrever nada.
 *
 * Consequência prática: ninguém ganha nem perde acesso ao aplicar isto.
 */
const migration: Migration = {
  id: '0031-capability-permissions',
  description:
    'Cria os índices das concessões de permissão por usuário (o padrão por papel continua no código).',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const grants = db.collection('permissiongrants');
    await grants.createIndex(
      { tenantId: 1, userId: 1, capability: 1 },
      { unique: true, name: 'tenantId_1_userId_1_capability_1' },
    );

    const existing = await grants.countDocuments({});
    log(
      `permissiongrants: índice único garantido; ${existing} concessão(ões) existente(s), nenhuma criada — o padrão por papel é o de hoje.`,
    );
  },
};

export default migration;
