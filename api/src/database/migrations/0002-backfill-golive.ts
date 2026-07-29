import type { Migration } from './types';

/**
 * Retrocompatibiliza o gate de go-live: toda loja que já existia ANTES do
 * campo `goLiveAt` estava, na prática, no ar. Publicá-las com `goLiveAt =
 * createdAt` garante que nenhuma vitrine saia do ar quando a nova versão passa
 * a esconder rascunhos (`goLiveAt = null`). Só cadastros feitos DEPOIS desta
 * migração nascem em rascunho e precisam publicar explicitamente.
 *
 * Idempotente: só toca em documentos onde `goLiveAt` ainda não existe.
 */
const migration: Migration = {
  id: '0002-backfill-golive',
  description:
    'Publica lojas pré-existentes (goLiveAt = createdAt) para o gate de ' +
    'go-live não tirar nenhuma vitrine do ar.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const tenants = db.collection('tenants');
    // `$set` a partir de createdAt via pipeline de update: mantém a data
    // original de criação como marco de publicação. Onde não houver createdAt
    // (improvável), cai para "agora" para não deixar a loja presa em rascunho.
    const result = await tenants.updateMany({ goLiveAt: { $exists: false } }, [
      { $set: { goLiveAt: { $ifNull: ['$createdAt', '$$NOW'] } } },
    ]);
    log(
      `tenants: ${result.modifiedCount} loja(s) pré-existente(s) publicada(s) ` +
        '(goLiveAt = createdAt).',
    );
  },
};

export default migration;
