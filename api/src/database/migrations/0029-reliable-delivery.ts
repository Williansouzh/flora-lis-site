import type { Migration } from './types';
import {
  DEFAULT_TEMPLATES,
  NOTIFICATION_TEMPLATE_KEYS,
} from '../../modules/communications/schemas/notification-template.schema';

interface LegacySettings {
  tenantId?: unknown;
  messageTemplates?: { key?: unknown; body?: unknown }[];
}

interface LegacyIntegration {
  tenantId?: unknown;
  webhookUrl?: unknown;
  webhookSecretEncrypted?: unknown;
  webhookActive?: unknown;
  webhookEvents?: unknown;
  lastDeliveryAt?: unknown;
  lastDeliveryError?: unknown;
}

/**
 * Índices da entrega confiável, textos versionados e assinatura de webhook.
 *
 * O texto que a loja já tinha escrito em Settings vira a **versão 1** dela;
 * quem nunca escreveu recebe o padrão da plataforma, também como versão 1.
 * Nada do que já foi enviado é reconstruído: e-mail antigo não vira registro
 * de entrega retroativo, porque não há como saber se ele chegou.
 */
const migration: Migration = {
  id: '0029-reliable-delivery',
  description:
    'Cria índices de notificações/webhooks, versiona os textos existentes e importa o webhook configurado como assinatura.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const templates = db.collection('notificationtemplates');
    await templates.createIndex(
      { tenantId: 1, key: 1, version: 1 },
      { unique: true, name: 'tenantId_1_key_1_version_1' },
    );
    await templates.createIndex(
      { tenantId: 1, key: 1 },
      {
        unique: true,
        name: 'tenantId_1_key_1_active',
        partialFilterExpression: { active: true },
      },
    );

    const notifications = db.collection('notifications');
    await notifications.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await notifications.createIndex({
      tenantId: 1,
      state: 1,
      nextAttemptAt: 1,
      leaseUntil: 1,
    });
    await notifications.createIndex({ tenantId: 1, aggregateId: 1, createdAt: -1 });

    const attempts = db.collection('deliveryattempts');
    await attempts.createIndex(
      { tenantId: 1, targetType: 1, targetId: 1, attempt: 1 },
      { unique: true, name: 'tenantId_1_targetType_1_targetId_1_attempt_1' },
    );
    await attempts.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 30 * 24 * 60 * 60 },
    );

    const subscriptions = db.collection('webhooksubscriptions');
    await subscriptions.createIndex(
      { tenantId: 1, url: 1 },
      { unique: true, name: 'tenantId_1_url_1' },
    );

    const deliveries = db.collection('webhookdeliveries');
    await deliveries.createIndex(
      { tenantId: 1, subscriptionId: 1, eventId: 1 },
      { unique: true, name: 'tenantId_1_subscriptionId_1_eventId_1' },
    );
    await deliveries.createIndex({
      tenantId: 1,
      state: 1,
      nextAttemptAt: 1,
      leaseUntil: 1,
    });
    await deliveries.createIndex(
      { deliveredAt: 1 },
      {
        expireAfterSeconds: 30 * 24 * 60 * 60,
        partialFilterExpression: { deliveredAt: { $type: 'date' } },
      },
    );

    const now = new Date();
    let created = 0;
    let fromStore = 0;
    const settings = db.collection<LegacySettings>('settings');
    for await (const setting of settings.find({})) {
      const tenantId = setting.tenantId;
      if (!tenantId) continue;
      const stored = new Map<string, string>();
      for (const template of setting.messageTemplates ?? []) {
        const key = typeof template.key === 'string' ? template.key : '';
        const body = typeof template.body === 'string' ? template.body.trim() : '';
        if (key && body) stored.set(key, body);
      }

      for (const key of NOTIFICATION_TEMPLATE_KEYS) {
        const existing = await templates.findOne({ tenantId, key });
        if (existing) continue;
        const custom = stored.get(key);
        await templates.insertOne({
          tenantId,
          key,
          version: 1,
          subject: DEFAULT_TEMPLATES[key].subject,
          body: custom ?? DEFAULT_TEMPLATES[key].body,
          source: custom ? 'store' : 'default',
          active: true,
          publishedBy: null,
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        });
        created += 1;
        if (custom) fromStore += 1;
      }
    }

    let imported = 0;
    const integrations = db.collection<LegacyIntegration>('integrationconfigs');
    for await (const config of integrations.find({})) {
      const url = typeof config.webhookUrl === 'string' ? config.webhookUrl.trim() : '';
      const secret =
        typeof config.webhookSecretEncrypted === 'string'
          ? config.webhookSecretEncrypted
          : '';
      if (!url || !secret || !config.tenantId) continue;
      const active = config.webhookActive === true;
      const result = await subscriptions.updateOne(
        { tenantId: config.tenantId, url },
        {
          $setOnInsert: {
            tenantId: config.tenantId,
            url,
            secretEncrypted: secret,
            events: Array.isArray(config.webhookEvents) ? config.webhookEvents : [],
            active,
            state: active ? 'healthy' : 'disabled',
            consecutiveFailures: 0,
            // O que a configuração já registrava; nenhuma entrega é inventada.
            lastDeliveryAt: config.lastDeliveryAt ?? null,
            lastDeliveryError:
              typeof config.lastDeliveryError === 'string'
                ? config.lastDeliveryError
                : '',
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount > 0) imported += 1;
    }

    log(
      `notificationtemplates: ${created} versão(ões) 1 criada(s) (${fromStore} com texto da loja); webhooksubscriptions: ${imported} endpoint(s) importado(s); nenhum envio passado foi reconstruído.`,
    );
  },
};

export default migration;
