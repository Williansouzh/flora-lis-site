import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, Schema, Types, createConnection } from 'mongoose';
import { runWithTenant, TenantContextMissingError } from './tenant-context';
import { SKIP_TENANT_SCOPE, tenantScoped } from './tenant-scope.plugin';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';
/* Subir o Mongo em memória passa dos 5s padrão quando a máquina está ocupada. */
jest.setTimeout(60_000);


interface ScopedRecord {
  name: string;
  tenantId: Types.ObjectId;
}

const TENANT_A = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439011', slug: 'a', name: 'Loja A', plan: 'pro',
});
const TENANT_B = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439012', slug: 'b', name: 'Loja B', plan: 'pro',
});

describe('tenantScoped — isolamento real no Mongo', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let model: Model<ScopedRecord>;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await createConnection(mongod.getUri()).asPromise();
    const schema = tenantScoped(new Schema<ScopedRecord>({
      name: { type: String, required: true },
    }));
    model = connection.model<ScopedRecord>('ScopedPluginTest', schema);
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await model.collection.deleteMany({});
  });

  it('carimba save com o contexto e sobrescreve tenantId do payload', async () => {
    const created = await runWithTenant(TENANT_A, () => model.create({
      name: 'registro-a', tenantId: new Types.ObjectId(TENANT_B.tenantId),
    }));
    expect(String(created.tenantId)).toBe(TENANT_A.tenantId);
  });

  it('falha fechado em save sem contexto mesmo com tenantId fornecido', async () => {
    await expect(model.create({
      name: 'tentativa', tenantId: new Types.ObjectId(TENANT_A.tenantId),
    })).rejects.toBeInstanceOf(TenantContextMissingError);
  });

  it('isola queries e ignora tentativa de trocar tenant pelo filtro', async () => {
    await runWithTenant(TENANT_A, () => model.create({ name: 'a' }));
    await runWithTenant(TENANT_B, () => model.create({ name: 'b' }));

    const visible = await runWithTenant(TENANT_A, () =>
      model.find({ tenantId: new Types.ObjectId(TENANT_B.tenantId) }).lean().exec(),
    );
    expect(visible.map((row) => row.name)).toEqual(['a']);
  });

  it('falha fechado em query sem contexto', async () => {
    await expect(model.find({}).exec())
      .rejects.toBeInstanceOf(TenantContextMissingError);
  });

  it('permite bypass explícito apenas pela opção auditável', async () => {
    await runWithTenant(TENANT_A, () => model.create({ name: 'a' }));
    await runWithTenant(TENANT_B, () => model.create({ name: 'b' }));

    const all = await model.find({})
      .setOptions({ [SKIP_TENANT_SCOPE]: true })
      .sort({ name: 1 })
      .lean()
      .exec();
    expect(all.map((row) => row.name)).toEqual(['a', 'b']);
  });

  it('carimba todos os insertMany com o contexto e rejeita ausência dele', async () => {
    const inserted = await runWithTenant(TENANT_A, () => model.insertMany([
      { name: 'a1' },
      { name: 'a2', tenantId: new Types.ObjectId(TENANT_B.tenantId) },
    ]));
    expect(inserted.map((row) => String(row.tenantId)))
      .toEqual([TENANT_A.tenantId, TENANT_A.tenantId]);

    await expect(model.insertMany([
      { name: 'escape', tenantId: new Types.ObjectId(TENANT_B.tenantId) },
    ])).rejects.toBeInstanceOf(TenantContextMissingError);
  });

  it('injeta o tenant como primeiro estágio de aggregate', async () => {
    await runWithTenant(TENANT_A, () => model.create({ name: 'a' }));
    await runWithTenant(TENANT_B, () => model.create({ name: 'b' }));

    const rows = await runWithTenant(TENANT_B, async () =>
      model.aggregate<{ name: string }>([{ $project: { _id: 0, name: 1 } }]).exec(),
    );
    expect(rows).toEqual([{ name: 'b' }]);
    await expect(model.aggregate([])).rejects.toBeInstanceOf(TenantContextMissingError);
  });
});
