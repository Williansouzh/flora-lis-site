import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0029-reliable-delivery';

jest.setTimeout(60_000);

describe('0029-reliable-delivery', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  it('versiona o texto da loja e importa o webhook configurado', async () => {
    const comTexto = new Types.ObjectId();
    const semTexto = new Types.ObjectId();
    await connection.db!.collection('settings').insertMany([
      {
        tenantId: comTexto,
        messageTemplates: [
          { key: 'orderConfirmation', body: 'Obrigada pelo carinho!' },
          { key: 'deliveryUpdate', body: '   ' },
        ],
      },
      { tenantId: semTexto, messageTemplates: [] },
    ]);
    await connection.db!.collection('integrationconfigs').insertMany([
      {
        tenantId: comTexto,
        webhookUrl: 'https://parceiro.example.com/hook',
        webhookSecretEncrypted: 'cofre:abc',
        webhookActive: true,
        webhookEvents: ['order.created'],
        lastDeliveryError: 'HTTP 500',
      },
      // Sem segredo: não vira assinatura, porque não haveria como assinar.
      {
        tenantId: semTexto,
        webhookUrl: 'https://outro.example.com/hook',
        webhookSecretEncrypted: '',
        webhookActive: false,
      },
    ]);
    const context = { connection, log: (): void => undefined };

    await migration.up(context);
    await migration.up(context);

    const templates = connection.db!.collection('notificationtemplates');
    // Quatro chaves por loja, uma única vez mesmo reexecutando.
    expect(await templates.countDocuments({})).toBe(8);
    expect(
      await templates.findOne({ tenantId: comTexto, key: 'orderConfirmation' }),
    ).toMatchObject({
      version: 1,
      body: 'Obrigada pelo carinho!',
      source: 'store',
      active: true,
    });
    // Texto em branco não conta como escolha da loja.
    expect(
      await templates.findOne({ tenantId: comTexto, key: 'deliveryUpdate' }),
    ).toMatchObject({ source: 'default' });
    expect(
      await templates.findOne({ tenantId: semTexto, key: 'orderConfirmation' }),
    ).toMatchObject({ source: 'default', version: 1 });

    const subscriptions = connection.db!.collection('webhooksubscriptions');
    expect(await subscriptions.countDocuments({})).toBe(1);
    expect(await subscriptions.findOne({ tenantId: comTexto })).toMatchObject({
      url: 'https://parceiro.example.com/hook',
      active: true,
      state: 'healthy',
      events: ['order.created'],
      lastDeliveryError: 'HTTP 500',
    });

    // Nenhuma entrega passada é reconstruída.
    expect(
      await connection.db!.collection('webhookdeliveries').countDocuments({}),
    ).toBe(0);
    expect(
      await connection.db!.collection('notifications').countDocuments({}),
    ).toBe(0);
  });

  it('cria os índices de unicidade e retenção', async () => {
    await migration.up({ connection, log: (): void => undefined });

    const names = async (collection: string) =>
      (await connection.db!.collection(collection).indexes()).map(
        (index) => index.name,
      );

    expect(await names('notifications')).toContain('tenantId_1_idempotencyKey_1');
    expect(await names('webhookdeliveries')).toContain(
      'tenantId_1_subscriptionId_1_eventId_1',
    );
    expect(await names('deliveryattempts')).toContain(
      'tenantId_1_targetType_1_targetId_1_attempt_1',
    );
    const ttl = (await connection.db!.collection('deliveryattempts').indexes())
      .find((index) => index.expireAfterSeconds !== undefined);
    expect(ttl?.expireAfterSeconds).toBe(30 * 24 * 60 * 60);
  });
});
