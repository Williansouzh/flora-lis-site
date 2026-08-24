import type { Migration } from './types';

/**
 * Campo de idioma do COMPRADOR.
 *
 * Existe por um motivo diferente do `locale` do operador. O painel resolve o
 * idioma a cada requisição, e um cookie basta: quem está lendo está logado ali
 * naquele instante. Um e-mail, não — ele é escrito horas depois, por um cron
 * ou pelo outbox, para alguém que não tem sessão aberta e cujo navegador não
 * está por perto para ser consultado. Sem este campo, todo e-mail de
 * fidelização e de carrinho abandonado sairia no idioma da LOJA, mesmo para um
 * cliente que já leu a vitrine inteira em outro.
 *
 * `null` = nunca escolheu; a resolução cai no padrão da loja, que é
 * exatamente o comportamento de antes deste campo. Nenhum cliente muda de
 * idioma por causa desta migração.
 */
const migration: Migration = {
  id: '0037-customer-locale',
  description: 'Adiciona a preferência de idioma ao cliente da vitrine.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const customers = db.collection('customers');
    const result = await customers.updateMany(
      { locale: { $exists: false } },
      { $set: { locale: null } },
    );

    log(
      `customers.locale: ${result.modifiedCount} cliente(s) marcado(s) como ` +
        'sem preferência; e-mails seguem saindo no idioma da loja.',
    );
  },
};

export default migration;
