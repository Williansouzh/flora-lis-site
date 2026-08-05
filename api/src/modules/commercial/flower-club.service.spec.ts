import type { Model } from 'mongoose';
import type { CronLockService } from 'src/common/scheduling/cron-lock.service';
import type { FinanceService } from '../finance/finance.service';
import type { TenantsService } from '../tenants/tenants.service';
import { FlowerClubService } from './flower-club.service';
import type {
  FlowerSubscriptionDocument,
  FlowerSubscriptionPlanDocument,
} from './schemas/commercial.schema';

const CYCLE_AT = new Date('2026-08-01T09:00:00Z');

function chain<T>(value: T) {
  return {
    sort: () => chain(value),
    limit: () => chain(value),
    lean: () => chain(value),
    exec: () => Promise.resolve(value),
  };
}

function build(options: { claimed?: boolean } = {}) {
  const subscription = {
    _id: 'sub-1',
    id: 'sub-1',
    planId: 'plan-1',
    status: 'active',
    nextDeliveryAt: CYCLE_AT,
    lastCycleAt: null,
    cyclesCount: 2,
    priceCents: 5900,
  } as unknown as FlowerSubscriptionDocument;

  const plan = {
    _id: 'plan-1',
    id: 'plan-1',
    name: 'Flor',
    price: 5900,
    frequency: 'monthly',
  } as unknown as FlowerSubscriptionPlanDocument;

  const subscriptions = {
    find: jest.fn().mockReturnValue(chain([subscription])),
    findById: jest.fn().mockReturnValue(chain(subscription)),
    updateOne: jest.fn().mockReturnValue({
      exec: () =>
        Promise.resolve({ modifiedCount: options.claimed === false ? 0 : 1 }),
    }),
    countDocuments: jest.fn().mockResolvedValue(1),
  } as unknown as Model<FlowerSubscriptionDocument>;

  const plans = {
    find: jest.fn().mockReturnValue(chain([plan])),
    findById: jest.fn().mockReturnValue(chain(plan)),
  } as unknown as Model<FlowerSubscriptionPlanDocument>;

  const finance = {
    ensureSubscriptionReceivable: jest.fn().mockResolvedValue({}),
  } as unknown as FinanceService;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([]),
  } as unknown as TenantsService;
  const locks = { run: jest.fn() } as unknown as CronLockService;

  const service = new FlowerClubService(
    subscriptions,
    plans,
    finance,
    tenants,
    locks,
  );
  return { service, subscriptions, plans, finance };
}

describe('FlowerClubService', () => {
  it('gera o recebível do ciclo e avança a próxima entrega', async () => {
    const { service, subscriptions, finance } = build();

    const processed = await service.processDueCycles(
      new Date('2026-08-02T06:00:00Z'),
    );

    expect(processed).toBe(1);
    const [filter, update] = (subscriptions.updateOne as jest.Mock).mock.calls[0];
    // A reivindicação inclui a data exata: quem perde a corrida não avança.
    expect(filter).toMatchObject({ nextDeliveryAt: CYCLE_AT, status: 'active' });
    expect(update.$set.nextDeliveryAt).toEqual(
      new Date(CYCLE_AT.getTime() + 30 * 24 * 60 * 60 * 1000),
    );
    expect(update.$inc).toEqual({ cyclesCount: 1 });
    // A chave do ciclo é a data — semanal e quinzenal não colidem no mês.
    expect(finance.ensureSubscriptionReceivable).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      '2026-08-01',
    );
  });

  it('quem perde a corrida do ciclo não emite cobrança', async () => {
    const { service, finance } = build({ claimed: false });

    const processed = await service.processDueCycles(
      new Date('2026-08-02T06:00:00Z'),
    );

    expect(processed).toBe(0);
    expect(finance.ensureSubscriptionReceivable).not.toHaveBeenCalled();
  });

  it('devolve o ciclo quando o financeiro falha', async () => {
    const { service, subscriptions, finance } = build();
    (finance.ensureSubscriptionReceivable as jest.Mock).mockRejectedValue(
      new Error('financeiro fora'),
    );

    await expect(
      service.processDueCycles(new Date('2026-08-02T06:00:00Z')),
    ).rejects.toThrow('financeiro fora');

    const rollback = (subscriptions.updateOne as jest.Mock).mock.calls[1];
    expect(rollback[1].$set.nextDeliveryAt).toEqual(CYCLE_AT);
    expect(rollback[1].$inc).toEqual({ cyclesCount: -1 });
  });

  it('MRR normaliza a frequência e usa o preço congelado da assinatura', async () => {
    const { service, plans } = build();
    // O plano foi reajustado para R$ 29; o assinante continua em R$ 59.
    (plans.find as jest.Mock).mockReturnValue(
      chain([{ _id: 'plan-1', price: 2900, frequency: 'weekly' }]),
    );

    const metrics = await service.metrics(new Date('2026-08-05T00:00:00Z'));

    // R$ 59 por SEMANA = R$ 252,86/mês. Somar R$ 59 direto faria o lojista
    // achar que fatura um quarto do que fatura.
    expect(metrics.mrrCents).toBe(25_286);
    expect(metrics.activeSubscribers).toBe(1);
    // 1 ativo + 1 cancelado nos últimos 30 dias = 50% de churn.
    expect(metrics.churnRate).toBe(0.5);
  });
});
