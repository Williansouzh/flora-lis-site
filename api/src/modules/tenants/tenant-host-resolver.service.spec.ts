import type { ConfigService } from '@nestjs/config';
import type { CacheInvalidationBus } from 'src/common/redis/cache-invalidation.bus';
import { TenantHostResolverService } from './tenant-host-resolver.service';

function setup(options: { platformDomain?: string; defaultTenantSlug?: string } = {}) {
  const exec = jest.fn().mockResolvedValue({ id: 'tenant-1' });
  const model = { findOne: jest.fn().mockReturnValue({ exec }) };
  let subscriber: (() => void) | undefined;
  const bus = {
    subscribe: jest.fn(async (_channel: string, callback: () => void) => {
      subscriber = callback;
    }),
    publish: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string) => options[key as keyof typeof options]),
  };
  return {
    service: new TenantHostResolverService(
      model as never,
      bus as unknown as CacheInvalidationBus,
      config as unknown as ConfigService,
    ),
    model,
    exec,
    bus,
    subscriber: () => subscriber,
  };
}

describe('TenantHostResolverService', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it.each(['', 'localhost', '127.0.0.1', '[::1]:3000'])(
    'resolves the default tenant for platform host %p',
    async (host) => {
      const { service, model } = setup();

      await service.resolve(host);

      expect(model.findOne).toHaveBeenCalledWith({ slug: 'flora-lis' });
    },
  );

  it('normalizes the configured platform root and uses a configured default', async () => {
    const { service, model } = setup({
      platformDomain: 'SHOPS.EXAMPLE',
      defaultTenantSlug: 'principal',
    });

    await service.resolve(' WWW.SHOPS.EXAMPLE:443 ');

    expect(model.findOne).toHaveBeenCalledWith({ slug: 'principal' });
  });

  it('resolves a single platform subdomain and rejects nested subdomains', async () => {
    const { service, model } = setup({ platformDomain: 'shops.example' });

    await service.resolve('Flora.SHOPS.EXAMPLE:3000');
    await expect(service.resolve('a.b.shops.example')).resolves.toBeNull();

    expect(model.findOne).toHaveBeenCalledTimes(1);
    expect(model.findOne).toHaveBeenCalledWith({ slug: 'flora' });
  });

  it('resolves localhost subdomains as tenant slugs for local storefront links', async () => {
    const { service, model } = setup({ platformDomain: 'shops.example' });

    await service.resolve('carta-de-amor.localhost:3000');

    expect(model.findOne).toHaveBeenCalledWith({ slug: 'carta-de-amor' });
  });

  it('falls back to default for malformed localhost subdomains', async () => {
    const { service, model } = setup({ platformDomain: 'shops.example' });

    await service.resolve('a.b.localhost:3000');

    expect(model.findOne).toHaveBeenCalledWith({ slug: 'flora-lis' });
  });

  it('fails a malformed empty subdomain back to the default tenant', async () => {
    const { service, model } = setup({ platformDomain: 'shops.example' });

    await service.resolve('.shops.example');

    expect(model.findOne).toHaveBeenCalledWith({ slug: 'flora-lis' });
  });

  it('only resolves custom domains with verified ownership', async () => {
    const { service, model } = setup({ platformDomain: 'shops.example' });

    await service.resolve('www.flores.example:443');

    expect(model.findOne).toHaveBeenCalledWith({
      customDomain: 'flores.example',
      customDomainStatus: 'verified',
    });
  });

  it('caches hits and misses until TTL expiration', async () => {
    const { service, model, exec } = setup({ platformDomain: 'shops.example' });
    exec.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'tenant-2' });

    await expect(service.resolve('missing.example')).resolves.toBeNull();
    await expect(service.resolve('missing.example')).resolves.toBeNull();
    expect(model.findOne).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(60_001);
    await expect(service.resolve('missing.example')).resolves.toEqual({ id: 'tenant-2' });
    expect(model.findOne).toHaveBeenCalledTimes(2);
  });

  it('invalidates locally, publishes, and accepts remote invalidation without echo', async () => {
    const { service, model, bus, subscriber } = setup({ platformDomain: 'shops.example' });
    await service.onModuleInit();
    await service.resolve('flora.shops.example');
    await service.resolve('flora.shops.example');
    expect(model.findOne).toHaveBeenCalledTimes(1);

    service.invalidate();
    expect(bus.publish).toHaveBeenCalledWith('tenant:cache:invalidate');
    await service.resolve('flora.shops.example');
    expect(model.findOne).toHaveBeenCalledTimes(2);

    subscriber()!();
    await service.resolve('flora.shops.example');
    expect(model.findOne).toHaveBeenCalledTimes(3);
    expect(bus.publish).toHaveBeenCalledTimes(1);
  });

  it('bounds arbitrary-host cache growth', async () => {
    const { service, model } = setup({ platformDomain: 'shops.example' });

    for (let index = 0; index <= 1000; index += 1) {
      await service.resolve(`custom-${index}.example`);
    }
    await service.resolve('custom-0.example');

    expect(model.findOne).toHaveBeenCalledTimes(1002);
  });

  describe('isServedHost', () => {
    it.each(['', 'localhost', 'loja.localhost', '2.24.31.169', '[::1]'])(
      'never allows a certificate for %p',
      async (host) => {
        const { service, model } = setup({ platformDomain: 'shops.example' });

        await expect(service.isServedHost(host)).resolves.toBe(false);
        expect(model.findOne).not.toHaveBeenCalled();
      },
    );

    it('allows the platform root and its www without a lookup', async () => {
      const { service, model } = setup({ platformDomain: 'shops.example' });

      await expect(service.isServedHost('shops.example')).resolves.toBe(true);
      await expect(service.isServedHost('WWW.shops.example')).resolves.toBe(true);
      expect(model.findOne).not.toHaveBeenCalled();
    });

    it('allows only hosts that resolve to a store', async () => {
      const { service, exec } = setup({ platformDomain: 'shops.example' });
      exec.mockResolvedValueOnce({ id: 'tenant-1' }).mockResolvedValueOnce(null);

      await expect(service.isServedHost('flora.shops.example')).resolves.toBe(true);
      await expect(service.isServedHost('ghost.shops.example')).resolves.toBe(false);
      await expect(service.isServedHost('a.b.shops.example')).resolves.toBe(false);
    });
  });
});
