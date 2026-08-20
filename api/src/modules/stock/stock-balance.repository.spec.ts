import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, Types, createConnection } from 'mongoose';
import { runWithTenant } from 'src/common/tenant-context';
import {
  StockBalance,
  StockBalanceSchema,
} from './schemas/stock-balance.schema';
import {
  StockLocation,
  StockLocationSchema,
} from './schemas/stock-location.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockLocationsRepository } from './stock-locations.repository';

jest.setTimeout(60_000);

const TENANT_A = {
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
};
const TENANT_B = {
  tenantId: '507f1f77bcf86cd799439012',
  slug: 'b',
  name: 'Loja B',
  plan: 'pro',
};

describe('Projection de saldo — repositories', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let balances: StockBalancesRepository;
  let locations: StockLocationsRepository;
  let balanceModel: Model<StockBalance>;
  let locationModel: Model<StockLocation>;
  const item = new Types.ObjectId();
  const location = new Types.ObjectId();

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await createConnection(mongod.getUri()).asPromise();
    balanceModel = connection.model(
      StockBalance.name,
      StockBalanceSchema,
    ) as unknown as Model<StockBalance>;
    locationModel = connection.model(
      StockLocation.name,
      StockLocationSchema,
    ) as unknown as Model<StockLocation>;
    await Promise.all([balanceModel.init(), locationModel.init()]);
    const productModel = connection.model(
      Product.name,
      ProductSchema,
    ) as unknown as Model<Product>;
    balances = new StockBalancesRepository(balanceModel as never, productModel as never);
    locations = new StockLocationsRepository(locationModel as never);
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await balanceModel.collection.deleteMany({});
    await locationModel.collection.deleteMany({});
  });

  it('cria a linha uma vez por loja, item e local', async () => {
    const first = await runWithTenant(TENANT_A, () =>
      balances.ensure(item, location),
    );
    const again = await runWithTenant(TENANT_A, () =>
      balances.ensure(item, location),
    );
    const other = await runWithTenant(TENANT_B, () =>
      balances.ensure(item, location),
    );

    expect(String(again._id)).toBe(String(first._id));
    expect(String(other._id)).not.toBe(String(first._id));
    const visible = await runWithTenant(TENANT_A, () =>
      balanceModel.find({}).lean().exec(),
    );
    expect(visible).toHaveLength(1);
  });

  it('aplica o delta apenas com a versão esperada', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);

      const applied = await balances.applyDelta(
        item,
        location,
        5,
        created.version,
        new Date(),
      );
      expect(applied).toMatchObject({ onHand: 5, available: 5, version: 1 });

      // Versão velha = escrita perdida; nada é aplicado silenciosamente.
      expect(
        await balances.applyDelta(item, location, 5, created.version, new Date()),
      ).toBeNull();
    });
  });

  it('recusa saída maior que o saldo e nunca fica negativo', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);
      await balances.applyDelta(item, location, 3, created.version, new Date());

      expect(
        await balances.applyDelta(item, location, -4, 1, new Date()),
      ).toBeNull();
      const current = await balances.findOne(item, location);
      expect(current?.onHand).toBe(3);
    });
  });

  it('serializa dois deltas concorrentes pela versão', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);
      const now = new Date();

      const [first, second] = await Promise.all([
        balances.applyDelta(item, location, 2, created.version, now),
        balances.applyDelta(item, location, 2, created.version, now),
      ]);

      expect([first, second].filter(Boolean)).toHaveLength(1);
      const current = await balances.findOne(item, location);
      expect(current?.onHand).toBe(2);
      expect(current?.version).toBe(1);
    });
  });

  it('reconstrói o saldo preservando o reservado', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);
      await balanceModel
        .updateOne({ _id: created._id }, { $set: { reserved: 2 } })
        .exec();

      const rebuilt = await balances.rebuild(item, location, 9);

      expect(rebuilt).toMatchObject({ onHand: 9, reserved: 2, available: 7 });
      expect(rebuilt?.version).toBe(created.version + 1);
    });
  });

  it('garante um único local padrão por loja', async () => {
    const first = await runWithTenant(TENANT_A, () => locations.ensureDefault());
    const again = await runWithTenant(TENANT_A, () => locations.ensureDefault());
    const other = await runWithTenant(TENANT_B, () => locations.ensureDefault());

    expect(String(again._id)).toBe(String(first._id));
    expect(String(other._id)).not.toBe(String(first._id));
    expect(first.isDefault).toBe(true);
    await expect(
      runWithTenant(TENANT_A, () =>
        locationModel.create({
          code: 'SEGUNDO',
          name: 'Depósito',
          isDefault: true,
          isActive: true,
        }),
      ),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('reserva apenas o que o disponível cobre, mesmo em corrida', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);
      await balances.applyDelta(item, location, 5, created.version, new Date());

      const [first, second] = await Promise.all([
        balances.hold(item, location, 4, 1),
        balances.hold(item, location, 4, 1),
      ]);
      expect([first, second].filter(Boolean)).toHaveLength(1);

      const afterHold = await balances.findOne(item, location);
      expect(afterHold).toMatchObject({ onHand: 5, reserved: 4, available: 1 });

      // O que sobrou não cobre outra reserva de 4.
      expect(
        await balances.hold(item, location, 4, afterHold!.version),
      ).toBeNull();
    });
  });

  it('consumir a reserva baixa onHand e reserved sem mexer no disponível', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);
      await balances.applyDelta(item, location, 5, created.version, new Date());
      const held = await balances.hold(item, location, 3, 1);

      const committed = await balances.commitHold(
        item,
        location,
        3,
        held!.version,
        new Date(),
      );

      expect(committed).toMatchObject({ onHand: 2, reserved: 0, available: 2 });
    });
  });

  it('liberar a reserva devolve o disponível sem tocar no onHand', async () => {
    await runWithTenant(TENANT_A, async () => {
      const created = await balances.ensure(item, location);
      await balances.applyDelta(item, location, 5, created.version, new Date());
      const held = await balances.hold(item, location, 3, 1);

      const released = await balances.releaseHold(
        item,
        location,
        3,
        held!.version,
      );

      expect(released).toMatchObject({ onHand: 5, reserved: 0, available: 5 });
      // Liberar de novo não cria saldo do nada.
      expect(
        await balances.releaseHold(item, location, 3, released!.version),
      ).toBeNull();
    });
  });
});
