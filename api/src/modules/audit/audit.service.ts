import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import {
  AuditAction,
  AuditLog,
  AuditLogDocument,
} from './schemas/audit-log.schema';

export interface AuditEntry {
  action: AuditAction;
  actor?: AuthenticatedUser;
  entity?: string;
  entityId?: string;
  summary?: string;
  changedFields?: string[];
  ip?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectModel(AuditLog.name)
    private readonly model: Model<AuditLogDocument>,
  ) {}

  /**
   * Grava um evento de auditoria.
   *
   * NUNCA propaga erro: auditoria é observabilidade, não regra de negócio.
   * Falhar o salvamento de um pedido porque o log não gravou seria trocar um
   * problema pequeno por um grande. A falha vai para o log da aplicação, que
   * por sua vez cai no Sentry.
   */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.model.create({
        action: entry.action,
        actorId: entry.actor?.sub ? new Types.ObjectId(entry.actor.sub) : null,
        actorEmail: entry.actor?.email ?? '',
        actorRole: entry.actor?.role ?? '',
        entity: entry.entity ?? '',
        entityId: entry.entityId ?? '',
        summary: entry.summary ?? '',
        changedFields: entry.changedFields ?? [],
        ip: entry.ip ?? '',
      });
    } catch (err) {
      this.logger.error(
        `Falha ao gravar auditoria "${entry.action}"`,
        err as Error,
      );
    }
  }

  /** Últimos eventos da loja atual (tenant-escopado pelo plugin). */
  async list(
    page = 1,
    limit = 50,
    action?: AuditAction,
  ): Promise<{ items: ApiEntity<AuditLog>[]; total: number; pages: number }> {
    const filter = action ? { action } : {};
    const [documents, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(filter),
    ]);
    return {
      items: documents.map(toApiEntity),
      total,
      pages: Math.ceil(total / limit),
    };
  }
}
