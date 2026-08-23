import type { Migration } from './types';

/**
 * Campo de idioma do operador do painel.
 *
 * Fica `null` para todo mundo: `null` significa "ainda não escolheu", e a
 * cadeia de resolução decide (cookie → Accept-Language → padrão da
 * plataforma). Preencher com 'pt-BR' aqui tornaria impossível distinguir quem
 * escolheu português de quem nunca foi perguntado — e prenderia todos à
 * escolha antiga no dia em que o padrão do produto mudasse.
 *
 * Nenhum comportamento muda: sem preferência salva, a resolução é a mesma de
 * antes deste campo existir.
 */
const migration: Migration = {
  id: '0036-admin-user-locale',
  description: 'Adiciona a preferência de idioma do painel ao usuário admin.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const users = db.collection('adminusers');
    const result = await users.updateMany(
      { locale: { $exists: false } },
      { $set: { locale: null } },
    );

    log(
      `adminusers.locale: ${result.modifiedCount} usuário(s) marcado(s) como ` +
        'sem preferência; a resolução segue idêntica.',
    );
  },
};

export default migration;
