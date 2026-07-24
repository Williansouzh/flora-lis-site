import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { TenantsService } from './tenants.service';

export interface TenantPurgeResult {
  tenantId: string;
  slug: string;
  /** Documentos removidos por coleção (apenas coleções com remoção > 0). */
  deleted: Record<string, number>;
}

/**
 * Cascata de exclusão definitiva de uma loja (LGPD/encerramento de contrato).
 *
 * Percorre TODOS os models registrados que possuem `tenantId` — qualquer
 * schema novo marcado com `tenantScoped()` entra automaticamente na cascata,
 * sem lista manual para esquecer de atualizar. Artefatos de auth referenciados
 * por admin (resets/OTPs) são removidos pelos ids dos admins da loja;
 * `auth_attempts` guarda apenas HMACs com TTL e expira sozinho.
 *
 * Proteções: a loja precisa estar SUSPENSA e o chamador confirma o slug —
 * exclusão definitiva nunca deve ser alcançável com um clique.
 *
 * Fora do banco: uploads no S3 ficam sob o prefixo `tenants/<id>/` e são
 * removidos pela rotina de storage documentada no runbook.
 */
@Injectable()
export class TenantPurgeService {
  private readonly logger = new Logger(TenantPurgeService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly tenants: TenantsService,
  ) {}

  async purge(tenantId: string, confirmSlug: string): Promise<TenantPurgeResult> {
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    if (tenant.status !== 'suspended') {
      throw new ConflictException(
        'Suspenda a loja antes de excluí-la definitivamente.',
      );
    }
    if (confirmSlug !== tenant.slug) {
      throw new ConflictException(
        'Confirmação inválida: informe o slug exato da loja em "confirm".',
      );
    }

    const tenantObjectId = new Types.ObjectId(tenantId);
    const deleted: Record<string, number> = {};

    // Ids dos admins ANTES de apagar a coleção — resets/OTPs referenciam-nos.
    const adminUsers = this.connection.models.AdminUser;
    const adminIds = adminUsers
      ? (
          await adminUsers
            .find({ tenantId: tenantObjectId })
            .setOptions({ skipTenantScope: true })
            .select({ _id: 1 })
            .lean()
            .exec()
        ).map((doc) => doc._id)
      : [];

    for (const modelName of Object.keys(this.connection.models)) {
      const model = this.connection.models[modelName];
      if (modelName === 'Tenant' || !model.schema.path('tenantId')) continue;
      const result = await model
        .deleteMany({ tenantId: tenantObjectId })
        .setOptions({ skipTenantScope: true })
        .exec();
      if (result.deletedCount > 0) {
        deleted[model.collection.name] = result.deletedCount;
      }
    }

    if (adminIds.length > 0) {
      for (const collectionName of ['passwordresets', 'otps']) {
        const result = await this.connection
          .collection(collectionName)
          .deleteMany({ adminUserId: { $in: adminIds } });
        if (result.deletedCount > 0) {
          deleted[collectionName] = result.deletedCount;
        }
      }
    }

    // O documento do tenant sai por último: se a cascata falhar no meio, a
    // loja continua resolvível/suspensa e a operação pode ser repetida.
    await this.tenants.remove(tenantId);

    // Auditoria de plataforma via log estruturado: o audit log da loja acabou
    // de ser apagado junto com ela, por definição.
    this.logger.log(
      `Tenant ${tenant.slug} (${tenantId}) excluído definitivamente: ` +
        JSON.stringify(deleted),
    );
    return { tenantId, slug: tenant.slug, deleted };
  }
}
