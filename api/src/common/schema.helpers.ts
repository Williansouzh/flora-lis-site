import { ToObjectOptions } from 'mongoose';

/**
 * Transform padrão do `toJSON`: expõe `id` (string) em vez de `_id`/`__v` e
 * remove o `passwordHash` se existir. Mantém os documentos com o mesmo shape
 * que o frontend já espera (`id`, sem segredos).
 */
export const baseToJSON: ToObjectOptions = {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: Record<string, unknown>) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.passwordHash;
    return ret;
  },
};
