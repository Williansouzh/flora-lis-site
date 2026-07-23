import { ToObjectOptions } from 'mongoose';

export type ApiEntity<T> = Omit<
  T,
  '_id' | '__v' | 'tenantId' | 'passwordHash' | 'sessionVersion'
> & {
  id: string;
  createdAt?: Date;
  updatedAt?: Date;
};

/**
 * Normaliza um resultado de `.lean()` para o mesmo contrato JSON dos schemas.
 * A função cria um objeto novo, portanto não altera o valor retornado pelo
 * driver. Campos internos/secretos seguem a mesma política de `baseToJSON`.
 */
export function toApiEntity<T extends object>(value: T): ApiEntity<T> {
  const source = value as T & {
    _id?: { toString(): string };
    __v?: unknown;
    tenantId?: unknown;
    passwordHash?: unknown;
    sessionVersion?: unknown;
  };
  const publicValue = { ...source } as Record<string, unknown>;
  delete publicValue._id;
  delete publicValue.__v;
  delete publicValue.tenantId;
  delete publicValue.passwordHash;
  delete publicValue.sessionVersion;
  return {
    ...publicValue,
    id: source._id?.toString() ?? '',
  } as ApiEntity<T>;
}

/**
 * Transform padrão do `toJSON`: expõe `id` (string) em vez de `_id`/`__v` e
 * remove o `passwordHash` se existir. Mantém os documentos com o mesmo shape
 * que o frontend já espera (`id`, sem segredos). `tenantId` é detalhe interno
 * do SaaS — nunca serializado para o cliente.
 */
export const baseToJSON: ToObjectOptions = {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: Record<string, unknown>) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.passwordHash;
    delete ret.tenantId;
    delete ret.sessionVersion;
    return ret;
  },
};
