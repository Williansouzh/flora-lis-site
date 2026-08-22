import type { Migration } from './types';

/**
 * Backfill dos campos de MERCADO e IDIOMA do tenant.
 *
 * Até aqui, moeda ('BRL'), fuso ('America/Sao_Paulo') e idioma ('pt-BR') eram
 * constantes espalhadas pelo código — o que impedia uma loja de operar em
 * outro fuso e prendia toda a plataforma a um mercado só.
 *
 * Esta migração NÃO muda o comportamento de nenhuma loja: o backfill grava
 * exatamente os valores que o código já assumia. O que ela faz é tornar esses
 * valores DADO em vez de constante, para que as próximas migrações de código
 * possam lê-los do tenant.
 *
 * Idempotente: cada `updateMany` filtra pela ausência do campo, então
 * re-executar (restore de backup, staging) não sobrescreve escolha de lojista.
 */
const migration: Migration = {
  id: '0035-tenant-locale-region',
  description:
    'Backfill de region/currency/timeZone/defaultLocale/supportedLocales nos tenants.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const tenants = db.collection('tenants');

    // Um $set por campo, cada um condicionado à AUSÊNCIA do campo. Um único
    // $set com todos os campos sobrescreveria quem já configurou um deles.
    const defaults: Array<[string, string | string[]]> = [
      ['region', 'BR'],
      ['currency', 'BRL'],
      ['timeZone', 'America/Sao_Paulo'],
      ['defaultLocale', 'pt-BR'],
      ['supportedLocales', ['pt-BR']],
    ];

    for (const [field, value] of defaults) {
      const result = await tenants.updateMany(
        { [field]: { $exists: false } },
        { $set: { [field]: value } },
      );
      if (result.modifiedCount > 0) {
        log(`tenants.${field}: ${result.modifiedCount} loja(s) preenchida(s).`);
      }
    }

    // Consultas da vitrine filtram por região quando a plataforma passar a
    // operar em mais de um mercado.
    await tenants.createIndex({ region: 1 });

    const total = await tenants.countDocuments({});
    log(
      `${total} loja(s) com mercado e idioma explícitos; nenhum comportamento alterado.`,
    );
  },
};

export default migration;
