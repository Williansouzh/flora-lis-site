import type { Migration } from './types';

/**
 * Índices do canal WhatsApp. **Nenhum dado é criado ou alterado.**
 *
 * O canal nasce desligado em todas as lojas (a configuração só existe depois
 * que alguém a preenche) e depende do plano com integrações. Ligar é opt-in
 * loja a loja, como o design do serviço prevê.
 */
const migration: Migration = {
  id: '0030-whatsapp-channel',
  description:
    'Cria os índices do canal WhatsApp (configuração por loja, conversa por contato e identidade do canal).',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const configs = db.collection('whatsappconfigs');
    await configs.createIndex(
      { tenantId: 1 },
      { unique: true, name: 'tenantId_1' },
    );
    // Um número da Meta atende UMA loja: sem isso, a mensagem de um cliente
    // poderia ser atribuída à loja errada.
    await configs.createIndex(
      { phoneNumberId: 1 },
      {
        unique: true,
        name: 'phoneNumberId_1',
        partialFilterExpression: { phoneNumberId: { $type: 'string' } },
      },
    );

    const conversations = db.collection('conversationrefs');
    await conversations.createIndex(
      { tenantId: 1, channel: 1, externalId: 1 },
      { unique: true, name: 'tenantId_1_channel_1_externalId_1' },
    );
    await conversations.createIndex({ tenantId: 1, state: 1, updatedAt: -1 });

    const identities = db.collection('channelidentities');
    await identities.createIndex(
      { tenantId: 1, channel: 1, externalId: 1 },
      { unique: true, name: 'identity_tenantId_1_channel_1_externalId_1' },
    );
    await identities.createIndex({ tenantId: 1, customerId: 1 });

    log(
      'Canal WhatsApp: índices criados; nenhuma loja foi ativada (opt-in por configuração).',
    );
  },
};

export default migration;
