import { Test } from '@nestjs/testing';
import { MongooseModule, getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { CronLockService } from '../src/common/scheduling/cron-lock.service';
import {
  CronLock,
  CronLockDocument,
  CronLockSchema,
} from '../src/common/scheduling/schemas/cron-lock.schema';

/**
 * Correção de concorrência do lock distribuído de crons. Cada `CronLockService`
 * criado à mão simula uma RÉPLICA distinta da API (instanceId próprio) sobre a
 * MESMA coleção Mongo — exatamente o cenário de escala horizontal.
 */
describe('CronLockService (e2e)', () => {
  let mongod: MongoMemoryServer;
  let model: Model<CronLockDocument>;
  let moduleRef: Awaited<ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>>;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    moduleRef = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(mongod.getUri()),
        MongooseModule.forFeature([
          { name: CronLock.name, schema: CronLockSchema },
        ]),
      ],
    }).compile();
    model = moduleRef.get<Model<CronLockDocument>>(getModelToken(CronLock.name));
    // O padrão depende do índice único em `name` para resolver a corrida.
    await model.createIndexes();
  });

  afterAll(async () => {
    await moduleRef.close();
    await mongod.stop();
  });

  afterEach(async () => {
    await model.deleteMany({});
  });

  /** Cada instância = uma réplica com identidade própria. */
  const replica = () => new CronLockService(model);

  it('executa a task quando o lock está livre', async () => {
    let ran = 0;
    const acquired = await replica().run('t:free', 60_000, async () => {
      ran += 1;
    });
    expect(acquired).toBe(true);
    expect(ran).toBe(1);
  });

  it('só UMA réplica executa quando duas disparam o mesmo tick', async () => {
    let ran = 0;
    const task = async () => {
      ran += 1;
      // Segura o lease um instante para garantir sobreposição real das duas.
      await new Promise((r) => setTimeout(r, 50));
    };
    const [a, b] = await Promise.all([
      replica().run('t:race', 60_000, task),
      replica().run('t:race', 60_000, task),
    ]);
    expect(ran).toBe(1);
    expect([a, b].filter(Boolean)).toHaveLength(1); // exatamente uma venceu
  });

  it('libera o lease ao terminar — o próximo tick readquire', async () => {
    const r = replica();
    expect(await r.run('t:seq', 60_000, async () => {})).toBe(true);
    // Sem esperar o TTL: como liberamos no finally, já está livre.
    expect(await replica().run('t:seq', 60_000, async () => {})).toBe(true);
  });

  it('a réplica perdedora NÃO executa sua task enquanto a outra segura o lock', async () => {
    let held = false;
    let loserRan = 0;
    // A vencedora fica presa numa barreira, mantendo o lease ativo.
    let releaseBarrier!: () => void;
    const barrier = new Promise<void>((r) => (releaseBarrier = r));

    const winner = replica().run('t:hold', 60_000, async () => {
      held = true;
      await barrier;
    });
    // Espera a vencedora tomar o lock antes da perdedora tentar.
    await new Promise((r) => setTimeout(r, 20));

    const loser = await replica().run('t:hold', 60_000, async () => {
      loserRan += 1;
    });
    expect(held).toBe(true);
    expect(loser).toBe(false);
    expect(loserRan).toBe(0);

    releaseBarrier();
    expect(await winner).toBe(true);
  });
});
