import type { ConfigService } from '@nestjs/config';
import type { Model } from 'mongoose';
import { runWithTenant, type TenantStore } from 'src/common/tenant-context';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import { AuthAttemptService } from './auth-attempt.service';
import type { AuthAttemptDocument } from './schemas/auth-attempt.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

const TENANT: TenantStore = tenantStoreFixture({
  tenantId: 'tenant-a', slug: 'flores-a', name: 'Flores A', plan: 'pro',
});

function findQuery(value: unknown) {
  return {
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

function build() {
  const collection = {
    findOneAndUpdate: jest.fn().mockResolvedValue({
      key: 'hash', groupKey: 'hash', failures: 1,
      windowStartedAt: new Date(), cleanupAt: new Date(), lockedUntil: null,
    }),
  };
  const model = {
    find: jest.fn().mockReturnValue(findQuery([])),
    deleteMany: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 2 }) }),
    collection,
  } as unknown as Model<AuthAttemptDocument>;
  const config = { get: jest.fn().mockReturnValue('hmac-secret-for-tests') } as unknown as ConfigService;
  const metrics = { authLockoutTriggered: jest.fn() } as unknown as OperationalMetricsService;
  const service = new AuthAttemptService(config, metrics, model);
  return { service, model, collection, metrics };
}

describe('AuthAttemptService', () => {
  it('recusa enquanto qualquer bucket está bloqueado e informa retry-after', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T12:00:00Z'));
    const { service, model } = build();
    (model.find as jest.Mock).mockReturnValue(findQuery([
      { lockedUntil: new Date('2026-08-01T12:01:01Z') },
      { lockedUntil: new Date('2026-08-01T12:00:30Z') },
    ]));

    const promise = runWithTenant(TENANT, () =>
      service.assertAllowed('admin-password', 'Admin@Example.com', '203.0.113.1'),
    );
    await expect(promise).rejects.toMatchObject({
      retryAfterSeconds: 61,
    });
    jest.useRealTimers();
  });

  it('persiste apenas HMACs isolados por tenant, sem email ou IP', async () => {
    const { service, collection } = build();
    await runWithTenant(TENANT, () =>
      service.recordFailure('admin-password', 'Admin@Example.com', '203.0.113.1'),
    );
    const tenantAKeys = (collection.findOneAndUpdate as jest.Mock).mock.calls
      .map((call) => call[0].key as string);
    const serialized = JSON.stringify((collection.findOneAndUpdate as jest.Mock).mock.calls);
    expect(serialized).not.toContain('Admin@Example.com');
    expect(serialized).not.toContain('203.0.113.1');
    expect(tenantAKeys.every((key) => /^[a-f0-9]{64}$/.test(key))).toBe(true);

    (collection.findOneAndUpdate as jest.Mock).mockClear();
    await runWithTenant({ ...TENANT, tenantId: 'tenant-b' }, () =>
      service.recordFailure('admin-password', 'Admin@Example.com', '203.0.113.1'),
    );
    const tenantBKeys = (collection.findOneAndUpdate as jest.Mock).mock.calls
      .map((call) => call[0].key as string);
    expect(tenantBKeys).not.toEqual(tenantAKeys);
  });

  it('contabiliza lockout e limpa atomicamente o grupo após sucesso', async () => {
    const { service, collection, model, metrics } = build();
    (collection.findOneAndUpdate as jest.Mock).mockResolvedValue({
      key: 'hash', groupKey: 'hash', failures: 5,
      windowStartedAt: new Date(), cleanupAt: new Date(),
      lockedUntil: new Date(Date.now() + 60_000),
    });

    await runWithTenant(TENANT, () =>
      service.recordFailure('customer-password', 'ana@example.com', '198.51.100.2'),
    );
    expect(metrics.authLockoutTriggered).toHaveBeenCalledTimes(1);

    await runWithTenant(TENANT, () =>
      service.clear('customer-password', 'ana@example.com', '198.51.100.2'),
    );
    expect(model.deleteMany).toHaveBeenCalledWith({
      groupKey: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
  });

  it('permite autenticação quando não existe lock ativo', async () => {
    const { service, model } = build();
    (model.find as jest.Mock).mockReturnValue(findQuery([
      { lockedUntil: null }, { lockedUntil: new Date(Date.now() - 1000) },
    ]));
    await expect(service.assertAllowed(
      'customer-password', 'ana@example.com', undefined,
    )).resolves.toBeUndefined();
  });

  it('arredonda retry-after para cima e nunca retorna menos de um segundo', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T12:00:00Z'));
    const { service, model } = build();
    (model.find as jest.Mock).mockReturnValue(findQuery([
      { lockedUntil: new Date('2026-08-01T12:00:00.001Z') },
    ]));
    await expect(service.assertAllowed(
      'admin-password', 'a@b.com', 'invalid-ip',
    )).rejects.toMatchObject({ retryAfterSeconds: 1 });
    jest.useRealTimers();
  });

  it('repete update sem upsert quando perde a corrida do índice único', async () => {
    const { service, collection } = build();
    (collection.findOneAndUpdate as jest.Mock)
      .mockRejectedValueOnce({ code: 11000 })
      .mockResolvedValue({
        key: 'hash', groupKey: 'hash', failures: 2,
        windowStartedAt: new Date(), cleanupAt: new Date(), lockedUntil: null,
      });

    await service.recordFailure('admin-password', 'a@b.com', '203.0.113.1');
    expect(collection.findOneAndUpdate).toHaveBeenNthCalledWith(
      3, expect.any(Object), expect.any(Array),
      expect.objectContaining({ upsert: false }),
    );
  });

  it('propaga erro de persistência que não é duplicidade', async () => {
    const { service, collection } = build();
    (collection.findOneAndUpdate as jest.Mock).mockRejectedValue({ code: 123 });
    await expect(service.recordFailure(
      'admin-password', 'a@b.com', '203.0.113.1',
    )).rejects.toEqual({ code: 123 });
  });

  it('falha quando o banco não devolve o bucket atualizado', async () => {
    const { service, collection } = build();
    (collection.findOneAndUpdate as jest.Mock).mockResolvedValue(null);
    await expect(service.recordFailure(
      'admin-password', 'a@b.com', '203.0.113.1',
    )).rejects.toThrow(/não foi possível persistir/i);
  });

  it('não incrementa métrica enquanto nenhum bucket está bloqueado', async () => {
    const { service, metrics } = build();
    await service.recordFailure('admin-password', 'a@b.com', undefined);
    expect(metrics.authLockoutTriggered).not.toHaveBeenCalled();
  });
});
