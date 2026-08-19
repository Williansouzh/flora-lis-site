import { Types } from 'mongoose';
import type { Migration } from './types';

interface LegacyProduct {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  name?: unknown;
  stock?: unknown;
}

const DEFAULT_LOCATION_CODE = 'PRINCIPAL';

function inventorySourceKey(productId: Types.ObjectId): string {
  return `legacy-product:${String(productId)}`;
}

/**
 * Cria a projection de saldo a partir de `Product.stock`.
 *
 * O saldo importado nasce como FATO do ledger: cada linha com quantidade tem
 * um movimento `opening_balance` correspondente, com chave determinística.
 * Reexecutar não soma nada — nem o movimento (chave única) nem o saldo
 * (`$setOnInsert`) — e `Product.stock` continua intocado.
 */
const migration: Migration = {
  id: '0016-stock-balance-projection',
  description:
    'Cria local padrão, saldos iniciais por item e os movimentos de abertura correspondentes.',
  async up({ connection, log }) {
    const db = connection.db;
    if (!db) throw new Error('Conexão sem banco selecionado.');

    const locations = db.collection('stocklocations');
    const balances = db.collection('stockbalances');
    const movements = db.collection('stockmovements');
    const items = db.collection('inventoryitems');
    const products = db.collection<LegacyProduct>('products');

    await locations.createIndex(
      { tenantId: 1, code: 1 },
      { unique: true, name: 'tenantId_1_code_1' },
    );
    await locations.createIndex(
      { tenantId: 1, isDefault: 1 },
      {
        unique: true,
        name: 'tenantId_1_isDefault_1',
        partialFilterExpression: { isDefault: true },
      },
    );
    await balances.createIndex(
      { tenantId: 1, inventoryItemId: 1, locationId: 1 },
      { unique: true, name: 'tenantId_1_inventoryItemId_1_locationId_1' },
    );
    await balances.createIndex({ tenantId: 1, locationId: 1, available: 1 });
    await movements.createIndex({
      tenantId: 1,
      inventoryItemId: 1,
      locationId: 1,
      createdAt: 1,
    });

    const locationByTenant = new Map<string, Types.ObjectId>();
    let createdLocations = 0;
    let createdBalances = 0;
    let openingMovements = 0;
    let createdItems = 0;

    for await (const product of products.find({})) {
      const tenantKey = String(product.tenantId);
      const now = new Date();

      let locationId = locationByTenant.get(tenantKey);
      if (!locationId) {
        const result = await locations.updateOne(
          { tenantId: product.tenantId, code: DEFAULT_LOCATION_CODE },
          {
            $setOnInsert: {
              tenantId: product.tenantId,
              code: DEFAULT_LOCATION_CODE,
              name: 'Loja',
              isDefault: true,
              isActive: true,
              createdAt: now,
              updatedAt: now,
            },
          },
          { upsert: true },
        );
        if (result.upsertedCount) createdLocations += 1;
        const location = await locations.findOne(
          { tenantId: product.tenantId, code: DEFAULT_LOCATION_CODE },
          { projection: { _id: 1 } },
        );
        if (!location) {
          throw new Error(`Local padrão não criado para a loja ${tenantKey}.`);
        }
        locationId = location._id;
        locationByTenant.set(tenantKey, locationId);
      }

      /*
       * O item pode faltar quando o produto foi criado depois de 0009. Criar
       * aqui, com a MESMA convenção, evita um produto sem saldo — e sem
       * inventar código diferente do que o backfill anterior usaria.
       */
      const sourceKey = inventorySourceKey(product._id);
      const itemResult = await items.updateOne(
        { tenantId: product.tenantId, sourceKey },
        {
          $setOnInsert: {
            tenantId: product.tenantId,
            code: `FG-${String(product._id).toUpperCase()}`,
            name:
              typeof product.name === 'string' && product.name.trim()
                ? product.name.trim()
                : `Produto ${String(product._id)}`,
            type: 'finished_good',
            unit: 'unit',
            lotTracked: true,
            defaultShelfLifeDays: null,
            isActive: true,
            sourceKey,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (itemResult.upsertedCount) createdItems += 1;

      const item = await items.findOne(
        { tenantId: product.tenantId, sourceKey },
        { projection: { _id: 1 } },
      );
      if (!item) {
        throw new Error(
          `InventoryItem ausente para o Product ${String(product._id)}.`,
        );
      }

      const onHand =
        typeof product.stock === 'number' && Number.isFinite(product.stock)
          ? Math.max(0, Math.trunc(product.stock))
          : 0;

      const balanceResult = await balances.updateOne(
        {
          tenantId: product.tenantId,
          inventoryItemId: item._id,
          locationId,
        },
        {
          $setOnInsert: {
            tenantId: product.tenantId,
            inventoryItemId: item._id,
            locationId,
            onHand,
            reserved: 0,
            available: onHand,
            version: 0,
            lastMovementAt: onHand > 0 ? now : null,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      );
      if (!balanceResult.upsertedCount) continue;
      createdBalances += 1;

      // Saldo zero não precisa de movimento: o ledger vazio já soma zero.
      if (onHand === 0) continue;
      const movementResult = await movements.updateOne(
        {
          tenantId: product.tenantId,
          sourceKey: `opening-balance:${String(item._id)}:${String(locationId)}`,
        },
        {
          $setOnInsert: {
            tenantId: product.tenantId,
            productId: product._id,
            productName:
              typeof product.name === 'string' ? product.name : 'Produto',
            type: 'opening_balance',
            delta: onHand,
            resultingStock: onHand,
            note: 'Saldo inicial importado de Product.stock.',
            by: 'sistema',
            orderId: null,
            sourceKey: `opening-balance:${String(item._id)}:${String(locationId)}`,
            inventoryItemId: item._id,
            locationId,
            createdAt: now,
          },
        },
        { upsert: true },
      );
      if (movementResult.upsertedCount) openingMovements += 1;
    }

    log(
      `stockbalances: ${createdLocations} local(is) padrão, ${createdItems} item(ns) complementados, ` +
        `${createdBalances} saldo(s) e ${openingMovements} movimento(s) de abertura. Product.stock não foi alterado.`,
    );
  },
};

export default migration;
