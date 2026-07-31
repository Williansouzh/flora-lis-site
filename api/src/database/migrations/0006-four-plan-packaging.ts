import type { Migration } from './types';

const migration: Migration = {
  id: '0006-four-plan-packaging',
  description: 'Prepara tenants para Grátis, Essencial, Profissional e Completo.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');
    const tenants = db.collection('tenants');

    // `pro` é mantido: continua sendo o identificador interno de Profissional.
    await tenants.updateMany(
      { plan: { $exists: false } },
      { $set: { plan: 'free' } },
    );
    await tenants.updateMany(
      { pendingPlan: { $exists: false } },
      { $set: { pendingPlan: null } },
    );
    await tenants.createIndex({ plan: 1, status: 1 });
    log('Planos existentes preservados; campo de troca pendente e índice criados.');
  },
};

export default migration;
