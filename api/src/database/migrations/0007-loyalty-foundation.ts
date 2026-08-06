import { DEFAULT_TIERS } from '../../modules/loyalty/loyalty-tiers';
import type { Migration } from './types';

/**
 * Fundação do programa de fidelidade.
 *
 * Estratégia de introdução numa base viva: **nada muda para quem já vende.**
 * Todas as lojas ganham o documento de configuração com `enabled: false`.
 *
 * O detalhe que evita o pior acidente possível: todo pedido ANTERIOR à
 * migração é carimbado como já acumulado (`loyaltyAccruedAt` preenchido).
 * Deixá-los nulos faria a varredura de acúmulo tratar um ano inteiro de
 * histórico como pendente e emitir, no primeiro tick, cashback retroativo
 * sobre tudo que a loja já vendeu.
 *
 * `deliveredAt` também fica nulo no histórico, de propósito: é o que impede
 * um convite de avaliação para pedidos entregues há meses.
 *
 * Nenhuma conta de fidelidade é criada aqui: elas nascem quando o cliente adere
 * (ou compra, se a loja desligar o opt-in). Criar carteira para todo mundo que
 * já comprou seria fabricar consentimento que ninguém deu.
 */
const migration: Migration = {
  id: '0007-loyalty-foundation',
  description:
    'Programa de fidelidade: configuração por loja, contas, razão e campos no pedido.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    // ——— Índices das coleções novas ———
    const programs = db.collection('loyaltyprograms');
    await programs.createIndex(
      { tenantId: 1 },
      { unique: true, name: 'tenantId_1' },
    );

    const accounts = db.collection('loyaltyaccounts');
    await accounts.createIndex(
      { tenantId: 1, email: 1 },
      { unique: true, name: 'tenantId_1_email_1' },
    );
    await accounts.createIndex(
      { tenantId: 1, referralCode: 1 },
      {
        unique: true,
        name: 'tenantId_1_referralCode_1',
        partialFilterExpression: { referralCode: { $gt: '' } },
      },
    );
    await accounts.createIndex({ tenantId: 1, customerId: 1 });

    const entries = db.collection('loyaltyentries');
    await entries.createIndex(
      { tenantId: 1, dedupeKey: 1 },
      { unique: true, name: 'tenantId_1_dedupeKey_1' },
    );
    await entries.createIndex({ tenantId: 1, accountId: 1, createdAt: -1 });
    await entries.createIndex(
      { tenantId: 1, accountId: 1, kind: 1, expiresAt: 1, createdAt: 1 },
      { partialFilterExpression: { remaining: { $gt: 0 } } },
    );
    await entries.createIndex(
      { tenantId: 1, kind: 1, expiresAt: 1 },
      { partialFilterExpression: { remaining: { $gt: 0 } } },
    );
    await entries.createIndex({ tenantId: 1, sourceType: 1, sourceId: 1 });

    // ——— Campos de fidelidade nos pedidos já existentes ———
    const orders = db.collection('orders');
    const now = new Date();
    const backfilled = await orders.updateMany(
      { loyaltyAccruedAt: { $exists: false } },
      {
        $set: {
          loyaltyAccountId: null,
          tierDiscount: 0,
          cashbackUsed: 0,
          // Carimbado como JÁ acumulado: ver o comentário do cabeçalho.
          loyaltyAccruedAt: now,
          loyaltyReversedAt: null,
          // Nulo mesmo nos entregues — não queremos convite retroativo.
          deliveredAt: null,
          reviewInviteSentAt: null,
        },
      },
    );
    await orders.createIndex({ tenantId: 1, loyaltyAccountId: 1 });

    // ——— Configuração desligada para cada loja existente ———
    const tenants = await db
      .collection('tenants')
      .find({}, { projection: { _id: 1 } })
      .toArray();
    let created = 0;
    for (const tenant of tenants) {
      const result = await programs.updateOne(
        { tenantId: tenant._id },
        { $setOnInsert: { tenantId: tenant._id, enabled: false } },
        { upsert: true },
      );
      if (result.upsertedCount) created += 1;

      /*
       * Os níveis são semeados numa escrita SEPARADA, e não no `$setOnInsert`
       * acima, por um motivo específico: `LoyaltyProgramService.get()` só
       * aplica `DEFAULT_TIERS` quando ELE cria o documento. Numa loja que já
       * passou por esta migração o documento existe, o `$setOnInsert` do
       * serviço nunca dispara, e `tiers` ficaria no default do schema — que é
       * lista VAZIA. Resultado: nenhum nível, para sempre, em toda loja
       * migrada. O filtro por `$exists` mantém a migração idempotente e não
       * ressuscita níveis de quem os apagou de propósito depois.
       */
      await programs.updateOne(
        { tenantId: tenant._id, tiers: { $exists: false } },
        { $set: { tiers: DEFAULT_TIERS } },
      );
    }

    // ——— Avaliações: vínculo com o pedido (compra verificada) ———
    const reviews = db.collection('reviews');
    await reviews.updateMany(
      { orderId: { $exists: false } },
      {
        $set: {
          orderId: '',
          customerEmail: '',
          occasion: '',
          pointsAwarded: 0,
          adminReply: '',
          isPinned: false,
        },
      },
    );
    // Uma avaliação por produto POR PEDIDO — o que impede farmar pontos
    // reenviando a mesma avaliação. Só vale para as novas (orderId != '').
    await reviews.createIndex(
      { tenantId: 1, orderId: 1, productId: 1 },
      {
        unique: true,
        name: 'tenantId_1_orderId_1_productId_1',
        partialFilterExpression: { orderId: { $gt: '' } },
      },
    );
    await reviews.createIndex({ tenantId: 1, productId: 1, occasion: 1 });

    // ——— Cupons: campos novos e o registro de resgate ———
    const coupons = db.collection('coupons');
    await coupons.updateMany(
      { ruleType: { $exists: false } },
      {
        $set: {
          perCustomerLimit: null,
          targetEmail: '',
          categories: [],
          // Cupom que já existia foi criado à mão pelo lojista.
          ruleType: 'manual',
          autoGenerated: false,
          campaignId: '',
        },
      },
    );
    await coupons.createIndex({ tenantId: 1, targetEmail: 1, ruleType: 1, isActive: 1 });

    const redemptions = db.collection('couponredemptions');
    await redemptions.createIndex(
      { tenantId: 1, couponId: 1, orderId: 1 },
      { unique: true, name: 'tenantId_1_couponId_1_orderId_1' },
    );
    await redemptions.createIndex({ tenantId: 1, couponId: 1, email: 1 });

    // ——— Clube das Flores: campos de recorrência ———
    const subscriptions = db.collection('flowersubscriptions');
    const planPrices = new Map<string, number>();
    for (const plan of await db.collection('flowersubscriptionplans').find({}).toArray()) {
      planPrices.set(String(plan._id), Number(plan.price ?? 0));
    }
    for (const subscription of await subscriptions
      .find({ priceCents: { $exists: false } })
      .toArray()) {
      await subscriptions.updateOne(
        { _id: subscription._id },
        {
          $set: {
            // Congela o preço que o plano tem HOJE: é o melhor palpite do que
            // foi combinado, e melhor que zero.
            priceCents: planPrices.get(String(subscription.planId)) ?? 0,
            startedAt: subscription.status === 'active' ? subscription.createdAt ?? null : null,
            canceledAt: subscription.status === 'canceled' ? subscription.createdAt ?? null : null,
            pausedAt: null,
            lastCycleAt: null,
            cyclesCount: 0,
          },
        },
      );
    }
    await subscriptions.createIndex({ tenantId: 1, status: 1, nextDeliveryAt: 1 });

    log(
      `Fidelidade inicializada: ${created} loja(s) configurada(s), ` +
        `${backfilled.modifiedCount} pedido(s) preparado(s).`,
    );
  },
};

export default migration;
