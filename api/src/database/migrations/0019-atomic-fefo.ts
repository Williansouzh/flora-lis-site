import { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyLot {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  productId?: Types.ObjectId;
  productName?: unknown;
  quantity?: unknown;
  inventoryItemId?: unknown;
}

interface BalanceRow {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  locationId: Types.ObjectId;
  onHand?: unknown;
}

/**
 * Prepara a alocação FEFO atômica: vincula os lotes existentes ao item/local,
 * dá versão a todos e cobre com um lote de abertura o saldo que existia sem
 * lote nenhum.
 *
 * O lote de abertura é marcado (`isLegacyOpening`) e nasce sem validade — ele
 * afirma "havia estoque aqui", não "esta remessa chegou nesta data". Sem essa
 * marca, dado velho passaria a parecer recebimento real.
 */
const migration: Migration = {
  id: '0019-atomic-fefo',
  description:
    'Vincula lotes a item/local, versiona o consumo e cria lote de abertura para saldo sem cobertura.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const lots = db.collection<LegacyLot>('stocklots');
    const balances = db.collection<BalanceRow>('stockbalances');
    const items = db.collection('inventoryitems');
    const allocations = db.collection('lotallocations');

    await lots.createIndex({
      tenantId: 1,
      inventoryItemId: 1,
      locationId: 1,
      quantity: 1,
      expiresAt: 1,
    });
    await allocations.createIndex(
      { tenantId: 1, idempotencyKey: 1 },
      { unique: true, name: 'tenantId_1_idempotencyKey_1' },
    );
    await allocations.createIndex({ tenantId: 1, lotId: 1, createdAt: 1 });
    await allocations.createIndex({ tenantId: 1, ownerId: 1, createdAt: 1 });

    // Toda linha precisa de versão antes de qualquer compare-and-swap.
    const versioned = await lots.updateMany(
      { version: { $exists: false } },
      { $set: { version: 0, isLegacyOpening: false } },
    );

    let linked = 0;
    let opened = 0;

    for await (const balance of balances.find({})) {
      const item = await items.findOne(
        { _id: balance.inventoryItemId },
        { projection: { sourceKey: 1 } },
      );
      const sourceKey =
        typeof item?.sourceKey === 'string' ? item.sourceKey : '';
      if (!sourceKey.startsWith('legacy-product:')) continue;
      const rawProductId = sourceKey.slice('legacy-product:'.length);
      if (!Types.ObjectId.isValid(rawProductId)) continue;
      const productId = new Types.ObjectId(rawProductId);

      const linkResult = await lots.updateMany(
        {
          tenantId: balance.tenantId,
          productId,
          $or: [{ inventoryItemId: null }, { inventoryItemId: { $exists: false } }],
        },
        {
          $set: {
            inventoryItemId: balance.inventoryItemId,
            locationId: balance.locationId,
          },
        },
      );
      linked += linkResult.modifiedCount;

      const onHand =
        typeof balance.onHand === 'number' ? Math.trunc(balance.onHand) : 0;
      if (onHand <= 0) continue;

      const [covered] = await lots
        .aggregate<{ total: number }>([
          {
            $match: {
              tenantId: balance.tenantId,
              inventoryItemId: balance.inventoryItemId,
              locationId: balance.locationId,
            },
          },
          { $group: { _id: null, total: { $sum: '$quantity' } } },
        ])
        .toArray();
      const missing = onHand - (covered?.total ?? 0);
      if (missing <= 0) continue;

      const now = new Date();
      const openingResult = await lots.updateOne(
        {
          tenantId: balance.tenantId,
          inventoryItemId: balance.inventoryItemId,
          locationId: balance.locationId,
          isLegacyOpening: true,
        },
        {
          $setOnInsert: {
            tenantId: balance.tenantId,
            productId,
            productName: 'Saldo de abertura',
            quantity: missing,
            initialQuantity: missing,
            expiresAt: null,
            cost: null,
            note: 'Lote de abertura: saldo que existia sem lote rastreado.',
            by: 'sistema',
            inventoryItemId: balance.inventoryItemId,
            locationId: balance.locationId,
            version: 0,
            isLegacyOpening: true,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (openingResult.upsertedCount) opened += 1;
    }

    log(
      `stocklots: ${versioned.modifiedCount} lote(s) versionado(s), ${linked} vinculado(s) a item/local ` +
        `e ${opened} lote(s) de abertura criado(s).`,
    );
  },
};

export default migration;
