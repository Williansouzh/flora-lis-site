import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import migration from './0019-atomic-fefo';

jest.setTimeout(60_000);

describe('0019-atomic-fefo', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  const tenantId = new Types.ObjectId();
  const locationId = new Types.ObjectId();

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(mongod.getUri()).asPromise();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    for (const name of ['stocklots', 'stockbalances', 'inventoryitems']) {
      await connection.db!.collection(name).deleteMany({});
    }
  });

  const context = () => ({ connection, log: (): void => undefined });

  async function seed(productId: Types.ObjectId, onHand: number) {
    const item = await connection.db!.collection('inventoryitems').insertOne({
      tenantId,
      sourceKey: `legacy-product:${String(productId)}`,
      name: 'Rosas',
    });
    await connection.db!.collection('stockbalances').insertOne({
      tenantId,
      inventoryItemId: item.insertedId,
      locationId,
      onHand,
      reserved: 0,
      available: onHand,
      version: 0,
    });
    return item.insertedId;
  }

  it('vincula lote existente, versiona e cobre só o que falta', async () => {
    const productId = new Types.ObjectId();
    const itemId = await seed(productId, 10);
    await connection.db!.collection('stocklots').insertOne({
      tenantId,
      productId,
      productName: 'Rosas',
      quantity: 4,
      initialQuantity: 4,
      expiresAt: new Date('2026-09-01'),
      cost: 100,
      inventoryItemId: null,
      createdAt: new Date(),
    });

    await migration.up(context());
    await migration.up(context());

    const lots = await connection
      .db!.collection('stocklots')
      .find({ tenantId })
      .toArray();
    expect(lots).toHaveLength(2);

    const existing = lots.find((entry) => entry.quantity === 4);
    expect(existing).toMatchObject({
      inventoryItemId: itemId,
      locationId,
      version: 0,
      isLegacyOpening: false,
    });

    // 10 de saldo, 4 cobertos: abertura cobre exatamente os 6 restantes.
    const opening = lots.find((entry) => entry.isLegacyOpening === true);
    expect(opening).toMatchObject({
      quantity: 6,
      expiresAt: null,
      productId,
    });
  });

  it('não cria abertura quando os lotes já cobrem o saldo', async () => {
    const productId = new Types.ObjectId();
    await seed(productId, 3);
    await connection.db!.collection('stocklots').insertOne({
      tenantId,
      productId,
      productName: 'Rosas',
      quantity: 3,
      initialQuantity: 3,
      expiresAt: null,
      inventoryItemId: null,
      createdAt: new Date(),
    });

    await migration.up(context());

    expect(
      await connection
        .db!.collection('stocklots')
        .countDocuments({ isLegacyOpening: true }),
    ).toBe(0);
  });

  it('saldo zero não ganha lote de abertura', async () => {
    await seed(new Types.ObjectId(), 0);

    await migration.up(context());

    expect(await connection.db!.collection('stocklots').countDocuments({})).toBe(
      0,
    );
  });
});
