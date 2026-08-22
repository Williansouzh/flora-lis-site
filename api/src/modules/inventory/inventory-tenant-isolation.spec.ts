import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, Types, createConnection } from 'mongoose';
import { runWithTenant } from 'src/common/tenant-context';
import {
  InventoryItem,
  InventoryItemSchema,
} from './schemas/inventory-item.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';
/* Subir o Mongo em memória passa dos 5s padrão quando a máquina está ocupada. */
jest.setTimeout(60_000);

const TENANT_A = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
});
const TENANT_B = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439012',
  slug: 'b',
  name: 'Loja B',
  plan: 'pro',
});

describe('InventoryItem — isolamento tenant', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let model: Model<InventoryItem>;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await createConnection(mongod.getUri()).asPromise();
    model = connection.model(
      `${InventoryItem.name}IsolationTest`,
      InventoryItemSchema,
      'inventoryitems_isolation_test',
    ) as unknown as Model<InventoryItem>;
    await model.init();
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await model.collection.deleteMany({});
  });

  it('permite o mesmo código em lojas distintas e não vaza nas queries', async () => {
    const data = {
      code: 'ROSA',
      name: 'Rosa',
      type: 'material' as const,
      unit: 'stem' as const,
      lotTracked: true,
      defaultShelfLifeDays: 7,
      isActive: true,
    };
    await runWithTenant(TENANT_A, () => model.create(data));
    await runWithTenant(TENANT_B, () => model.create(data));

    const visible = await runWithTenant(TENANT_A, () =>
      model.find({}).lean().exec(),
    );
    expect(visible).toHaveLength(1);
    expect(String((visible[0] as unknown as { tenantId: Types.ObjectId }).tenantId))
      .toBe(TENANT_A.tenantId);

    await expect(runWithTenant(TENANT_A, () => model.create(data)))
      .rejects.toMatchObject({ code: 11000 });
  });
});
