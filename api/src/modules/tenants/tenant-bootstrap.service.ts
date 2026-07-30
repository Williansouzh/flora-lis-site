import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Connection, Model } from 'mongoose';
import { Tenant, TenantDocument } from './schemas/tenant.schema';

/** Coleções tenant-escopadas que podem ter documentos legados (pré-SaaS). */
const SCOPED_COLLECTIONS = [
  'products',
  'events',
  'registrations',
  'orders',
  'customers',
  'adminusers',
  'pickuppoints',
  'settings',
  'coupons',
  'reviews',
  'stocklots',
  'stockmovements',
];

/** Índices únicos globais da era single-tenant → substituídos por compostos. */
const LEGACY_UNIQUE_INDEXES: Array<{ collection: string; index: string }> = [
  { collection: 'products', index: 'slug_1' },
  { collection: 'events', index: 'slug_1' },
  { collection: 'customers', index: 'email_1' },
  { collection: 'adminusers', index: 'email_1' },
  { collection: 'coupons', index: 'code_1' },
];

/**
 * Migração idempotente executada no boot:
 *  1. garante o tenant padrão (a loja original Flora & Lis);
 *  2. carimba `tenantId` em documentos legados que não o possuem;
 *  3. derruba índices únicos globais que conflitam com os compostos por tenant.
 *
 * Usa o driver nativo (`connection.collection`) de propósito: ignora o plugin
 * de escopo — aqui é exatamente a exceção auditável.
 */
@Injectable()
export class TenantBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TenantBootstrapService.name);

  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const defaultTenant = await this.ensureDefaultTenant();
    await this.stampLegacyDocuments(defaultTenant);
    await this.dropLegacyIndexes();
    await this.ensureSuperadmin(defaultTenant);
  }

  private async ensureDefaultTenant(): Promise<TenantDocument> {
    const slug = this.config.get<string>('defaultTenantSlug') ?? 'flora-lis';
    const name = this.config.get<string>('defaultTenantName') ?? 'Flora & Lis';
    const tenant = await this.tenantModel.findOneAndUpdate(
      { slug },
      {
        // A loja PADRÃO da plataforma nasce publicada: é a Flora & Lis original,
        // não um cadastro em rascunho. Sem `goLiveAt` aqui o gate de go-live
        // esconderia a vitrine (este bootstrap roda ANTES do seed, então o
        // `$setOnInsert` do seed não a alcançaria).
        $setOnInsert: {
          name,
          slug,
          plan: 'pro',
          onboardingCompleted: true,
          goLiveAt: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    return tenant;
  }

  private async stampLegacyDocuments(tenant: TenantDocument): Promise<void> {
    let stamped = 0;
    for (const name of SCOPED_COLLECTIONS) {
      const res = await this.connection
        .collection(name)
        .updateMany({ tenantId: { $exists: false } }, { $set: { tenantId: tenant._id } });
      stamped += res.modifiedCount;
    }
    if (stamped > 0) {
      this.logger.log(
        `Migração multi-tenant: ${stamped} documentos legados atribuídos à loja "${tenant.slug}".`,
      );
    }
  }

  /**
   * Cria/atualiza o superadmin da plataforma a partir de SUPERADMIN_EMAIL e
   * SUPERADMIN_PASSWORD. O usuário vive no tenant padrão, mas o papel
   * `superadmin` autoriza a gestão de todas as lojas.
   */
  private async ensureSuperadmin(tenant: TenantDocument): Promise<void> {
    const email = this.config.get<string>('superadminEmail')?.toLowerCase().trim();
    const password = this.config.get<string>('superadminPassword');
    if (!email || !password) return;

    const passwordHash = await bcrypt.hash(password, 10);
    const res = await this.connection.collection('adminusers').updateOne(
      { tenantId: tenant._id, email },
      {
        $set: { passwordHash, role: 'superadmin' },
        $setOnInsert: {
          name: 'Plataforma',
          email,
          tenantId: tenant._id,
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
    if (res.upsertedCount > 0) {
      this.logger.log(`Superadmin criado: ${email}`);
    }
  }

  private async dropLegacyIndexes(): Promise<void> {
    for (const { collection, index } of LEGACY_UNIQUE_INDEXES) {
      try {
        await this.connection.collection(collection).dropIndex(index);
        this.logger.log(`Índice legado removido: ${collection}.${index}`);
      } catch {
        // Índice já não existe — estado esperado após a primeira execução.
      }
    }
  }
}
