import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CacheInvalidationBus } from 'src/common/redis/cache-invalidation.bus';
import { Tenant, TenantDocument } from './schemas/tenant.schema';

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 1000;
const CACHE_CHANNEL = 'tenant:cache:invalidate';

interface CacheEntry {
  tenant: TenantDocument | null;
  expiresAt: number;
}

/** Resolução de host no caminho quente HTTP, com cache local e invalidação distribuída. */
@Injectable()
export class TenantHostResolverService implements OnModuleInit {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly platformDomain: string;
  private readonly defaultSlug: string;

  constructor(
    @InjectModel(Tenant.name) private readonly model: Model<TenantDocument>,
    private readonly cacheBus: CacheInvalidationBus,
    config: ConfigService,
  ) {
    this.platformDomain = (config.get<string>('platformDomain') ?? '').toLowerCase();
    this.defaultSlug = config.get<string>('defaultTenantSlug') ?? 'flora-lis';
  }

  async onModuleInit(): Promise<void> {
    await this.cacheBus.subscribe(CACHE_CHANNEL, () => this.cache.clear());
  }

  invalidate(): void {
    this.cache.clear();
    this.cacheBus.publish(CACHE_CHANNEL);
  }

  async resolve(rawHost: string): Promise<TenantDocument | null> {
    const host = normalizeHost(rawHost);
    if (!host) return this.findBySlugCached(this.defaultSlug);

    if (host === this.platformDomain || host === 'localhost' || isIpAddress(host)) {
      return this.findBySlugCached(this.defaultSlug);
    }

    // No desenvolvimento, loja.localhost:3000 é o equivalente local de
    // loja.<PLATFORM_DOMAIN>. O navegador resolve esse host para loopback,
    // mas ele não pertence ao domínio configurado da plataforma.
    if (host.endsWith('.localhost')) {
      const subdomain = host.slice(0, -'.localhost'.length);
      if (!subdomain || subdomain.includes('.')) {
        return this.findBySlugCached(this.defaultSlug);
      }
      return this.findBySlugCached(subdomain);
    }

    if (this.platformDomain && host.endsWith(`.${this.platformDomain}`)) {
      const subdomain = host.slice(0, -(this.platformDomain.length + 1));
      if (!subdomain) {
        return this.findBySlugCached(this.defaultSlug);
      }
      if (subdomain.includes('.')) return null;
      return this.findBySlugCached(subdomain);
    }

    return this.findByCustomDomainCached(host);
  }

  /**
   * Diz ao proxy de borda (Caddy, TLS sob demanda) se vale emitir certificado
   * para `rawHost`: só a raiz da plataforma e hosts que resolvem para uma loja.
   * Sem esse filtro, qualquer domínio apontado para o IP consumiria o rate
   * limit do Let's Encrypt.
   */
  async isServedHost(rawHost: string): Promise<boolean> {
    const host = rawHost.toLowerCase().trim();
    if (!host || host === 'localhost' || host.endsWith('.localhost') || isIpAddress(host)) {
      return false;
    }
    if (this.platformDomain && normalizeHost(host) === this.platformDomain) return true;
    return (await this.resolve(host)) !== null;
  }

  private findBySlugCached(slug: string): Promise<TenantDocument | null> {
    return this.cached(`slug:${slug}`, () =>
      this.model.findOne({ slug }).exec(),
    );
  }

  private findByCustomDomainCached(host: string): Promise<TenantDocument | null> {
    return this.cached(`domain:${host}`, () =>
      this.model
        .findOne({ customDomain: host, customDomainStatus: 'verified' })
        .exec(),
    );
  }

  private async cached(
    key: string,
    loader: () => Promise<TenantDocument | null>,
  ): Promise<TenantDocument | null> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.tenant;
    const tenant = await loader();
    if (this.cache.size >= CACHE_MAX_ENTRIES) this.cache.clear();
    this.cache.set(key, { tenant, expiresAt: Date.now() + CACHE_TTL_MS });
    return tenant;
  }
}

function normalizeHost(raw: string): string {
  return raw.toLowerCase().trim().replace(/:\d+$/, '').replace(/^www\./, '');
}

function isIpAddress(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
}
