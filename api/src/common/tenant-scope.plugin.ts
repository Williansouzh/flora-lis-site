import {
  Query,
  Schema,
  Types,
  type CallbackWithoutResultAndOptionalError,
  type PipelineStage,
} from 'mongoose';
import { requireTenantId } from './tenant-context';

/**
 * Opção de query para pular o escopo de tenant conscientemente:
 * `model.find().setOptions({ skipTenantScope: true })`.
 * Uso legítimo: webhooks (resolvem o tenant pelo payload), migrações e rotinas
 * de plataforma (superadmin). Todo uso deve ser auditável via grep.
 */
export const SKIP_TENANT_SCOPE = 'skipTenantScope' as const;

declare module 'mongoose' {
  interface QueryOptions {
    [SKIP_TENANT_SCOPE]?: boolean;
  }
}

const QUERY_MIDDLEWARE = [
  'find',
  'findOne',
  'countDocuments',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'distinct',
] as const;

/**
 * Torna um schema multi-tenant:
 *  - adiciona `tenantId` (ObjectId, obrigatório, indexado);
 *  - injeta `tenantId` do contexto em TODAS as queries/aggregations (fail-fast
 *    quando não há contexto — vazamento silencioso entre lojas é inaceitável);
 *  - carimba `tenantId` em save/insertMany.
 *
 * Em upserts, o `tenantId` do filtro é copiado para o documento inserido pelo
 * próprio MongoDB (igualdade simples no filtro) — o singleton de Settings por
 * tenant depende disso.
 */
export interface TenantScopedOptions {
  /**
   * Cria o índice simples `{ tenantId: 1 }` (default). Desligue quando o
   * schema já declara um índice próprio começando por tenantId (ex.: o único
   * de Settings) — dois índices sobre a mesma chave geram warning do Mongoose
   * e desperdiçam escrita.
   */
  indexTenantId?: boolean;
}

export function tenantScoped(
  schema: Schema,
  { indexTenantId = true }: TenantScopedOptions = {},
): Schema {
  schema.add({
    tenantId: { type: Types.ObjectId, required: true, index: indexTenantId },
  });

  for (const op of QUERY_MIDDLEWARE) {
    schema.pre(
      op,
      function (this: Query<unknown, unknown>, next: CallbackWithoutResultAndOptionalError) {
        if (this.getOptions()[SKIP_TENANT_SCOPE]) return next();
        try {
          // Sobrescreve qualquer tenantId vindo do filtro: o contexto é a
          // única fonte de verdade dentro de uma request.
          this.setQuery({ ...this.getFilter(), tenantId: requireTenantId(op) });
          next();
        } catch (err) {
          next(err as Error);
        }
      },
    );
  }

  // `required: true` valida no save; setamos antes, no validate.
  schema.pre('validate', function (next) {
    try {
      // O payload nunca escolhe o tenant. Mesmo que venha carimbado, o valor
      // do contexto sobrescreve-o; sem contexto, a escrita falha fechada.
      this.set(
        'tenantId',
        new Types.ObjectId(requireTenantId('validate')),
      );
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  schema.pre('insertMany', function (next, docs: Record<string, unknown>[]) {
    try {
      const tenantId = new Types.ObjectId(requireTenantId('insertMany'));
      for (const doc of docs) {
        doc.tenantId = tenantId;
      }
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  schema.pre('aggregate', function (next) {
    if (this.options?.[SKIP_TENANT_SCOPE]) return next();
    try {
      // Aggregations não fazem cast automático — ObjectId explícito.
      const match: PipelineStage.Match = {
        $match: { tenantId: new Types.ObjectId(requireTenantId('aggregate')) },
      };
      this.pipeline().unshift(match);
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  return schema;
}
