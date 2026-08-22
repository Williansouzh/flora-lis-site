import { runWithTenant } from 'src/common/tenant-context';
import { parseTrustedProxies } from '../trusted-proxy';
import { normalizeClientIp, rateLimitTracker } from './client-tracker';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

describe('rate limit client tracker', () => {
  it('combina tenant e IP já resolvido pelo Express', () => {
    const tracker = runWithTenant(
      tenantStoreFixture({
        tenantId: '507f1f77bcf86cd799439011',
        slug: 'tenant-a',
        name: 'Tenant A',
        plan: 'pro',
      }),
      () =>
        rateLimitTracker({
          ip: '::ffff:203.0.113.8',
        }),
    );

    expect(tracker).toBe('507f1f77bcf86cd799439011:203.0.113.8');
  });

  it('normaliza valores ausentes e limita cardinalidade', () => {
    expect(normalizeClientIp(undefined)).toBe('unknown');
    expect(normalizeClientIp('a'.repeat(100))).toHaveLength(64);
  });

  it('recusa confiança irrestrita e aceita allowlist explícita', () => {
    expect(() => parseTrustedProxies('true')).toThrow(/explícitos/);
    expect(() => parseTrustedProxies('*')).toThrow(/explícitos/);
    expect(parseTrustedProxies('loopback, 10.0.0.0/8')).toEqual([
      'loopback',
      '10.0.0.0/8',
    ]);
  });
});
