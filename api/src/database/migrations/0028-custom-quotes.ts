import { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyRequest {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  status?: unknown;
  quotedPrice?: unknown;
  adminNotes?: unknown;
  createdAt?: Date;
}

/** O status original da solicitação diz o que aconteceu com aquele preço. */
const STATE_BY_STATUS: Record<string, string> = {
  quoted: 'published',
  approved: 'accepted',
  rejected: 'rejected',
};

/**
 * Converte o `quotedPrice` existente em uma versão de orçamento legada.
 *
 * Só quando há preço: solicitação sem valor orçado não vira orçamento vazio.
 * O status original é **preservado** — a versão legada apenas o traduz para o
 * ciclo novo, sem reabrir nada nem inventar aceite.
 */
const migration: Migration = {
  id: '0028-custom-quotes',
  description:
    'Cria índices dos orçamentos e importa o preço orçado existente como versão 1.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const quotes = db.collection('customquotes');
    await quotes.createIndex(
      { tenantId: 1, requestId: 1, version: 1 },
      { unique: true, name: 'tenantId_1_requestId_1_version_1' },
    );
    await quotes.createIndex({ tenantId: 1, state: 1, validUntil: 1 });
    await quotes.createIndex(
      { tenantId: 1, convertedOrderId: 1 },
      {
        unique: true,
        name: 'tenantId_1_convertedOrderId_1',
        partialFilterExpression: { convertedOrderId: { $type: 'objectId' } },
      },
    );

    const requests = db.collection<LegacyRequest>('custom_order_requests');
    let imported = 0;
    for await (const request of requests.find({})) {
      const price =
        typeof request.quotedPrice === 'number' && request.quotedPrice > 0
          ? Math.trunc(request.quotedPrice)
          : 0;
      if (price <= 0) continue;

      const status =
        typeof request.status === 'string' ? request.status : 'quoted';
      const now = new Date();
      const result = await quotes.updateOne(
        { tenantId: request.tenantId, requestId: request._id, version: 1 },
        {
          $setOnInsert: {
            tenantId: request.tenantId,
            requestId: request._id,
            version: 1,
            lines: [
              {
                description: 'Orçamento registrado antes do versionamento',
                quantity: 1,
                unitPrice: price,
              },
            ],
            total: price,
            notes:
              typeof request.adminNotes === 'string' ? request.adminNotes : '',
            state: STATE_BY_STATUS[status] ?? 'published',
            // Sem token: orçamento antigo foi combinado fora do sistema.
            responseTokenHash: '',
            validUntil: null,
            publishedAt: request.createdAt ?? now,
            decidedAt: status === 'quoted' ? null : (request.createdAt ?? now),
            convertedOrderId: null,
            decisionReason: '',
            createdAt: request.createdAt ?? now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount) imported += 1;
    }

    log(
      `customquotes: ${imported} orçamento(s) legado(s) importado(s) como versão 1; status original preservado.`,
    );
  },
};

export default migration;
