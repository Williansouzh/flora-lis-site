import { Test } from '@nestjs/testing';
import { MongooseModule, getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { StorageUsageService } from '../src/modules/storage/storage-usage.service';
import {
  TenantStorage,
  TenantStorageDocument,
  TenantStorageSchema,
} from '../src/modules/storage/schemas/tenant-storage.schema';
import { runWithTenant } from '../src/common/tenant-context';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

/**
 * Contador de storage: seed lazy, reserva atômica contra a quota e isolamento
 * por loja. Roda dentro de runWithTenant porque o schema é tenant-escopado.
 */
describe('StorageUsageService (e2e)', () => {
  let mongod: MongoMemoryServer;
  let model: Model<TenantStorageDocument>;
  let service: StorageUsageService;
  let moduleRef: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>
  >;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    moduleRef = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(mongod.getUri()),
        MongooseModule.forFeature([
          { name: TenantStorage.name, schema: TenantStorageSchema },
        ]),
      ],
    }).compile();
    model = moduleRef.get(getModelToken(TenantStorage.name));
    await model.createIndexes(); // índice único de tenantId (corrida do seed)
    service = new StorageUsageService(model);
  });

  afterAll(async () => {
    await moduleRef.close();
    await mongod.stop();
  });

  /** Cada teste roda sob uma loja nova, isolada. */
  function inTenant<T>(fn: () => Promise<T>): Promise<T> {
    return runWithTenant(
      tenantStoreFixture({
        tenantId: new Types.ObjectId().toString(),
        slug: 's',
        name: 'Loja',
        plan: 'free',
      }),
      fn,
    );
  }

  it('pede seed na primeira reserva e passa a contar depois', async () => {
    await inTenant(async () => {
      const first = await service.reserve(100, 1000);
      expect(first.status).toBe('needs-init');

      const seeded = await service.reserve(100, 1000, 400);
      expect(seeded).toEqual({ status: 'ok', usedBytes: 500 });

      const next = await service.reserve(100, 1000);
      expect(next).toEqual({ status: 'ok', usedBytes: 600 });
    });
  });

  it('rejeita quando o incremento estoura a quota, sem alterar o contador', async () => {
    await inTenant(async () => {
      await service.reserve(900, 1000, 0); // usedBytes = 900
      const exceeded = await service.reserve(200, 1000); // 900+200 > 1000
      expect(exceeded.status).toBe('exceeded');
      expect(exceeded.usedBytes).toBe(900); // inalterado
    });
  });

  it('permite reservar exatamente até a quota', async () => {
    await inTenant(async () => {
      await service.reserve(0, 1000, 900);
      const exact = await service.reserve(100, 1000); // 900+100 == 1000
      expect(exact).toEqual({ status: 'ok', usedBytes: 1000 });
    });
  });

  it('release devolve bytes e nunca desce abaixo de zero', async () => {
    await inTenant(async () => {
      await service.reserve(0, 1000, 300);
      expect((await service.release(100)).usedBytes).toBe(200);
      expect((await service.release(999)).usedBytes).toBe(0); // piso em 0
    });
  });

  it('contadores de lojas diferentes não se misturam', async () => {
    const a = await inTenant(async () => {
      await service.reserve(0, 1000, 100);
      return (await service.reserve(50, 1000)).usedBytes;
    });
    const b = await inTenant(async () => {
      await service.reserve(0, 1000, 700);
      return (await service.reserve(50, 1000)).usedBytes;
    });
    expect(a).toBe(150);
    expect(b).toBe(750);
  });
});
