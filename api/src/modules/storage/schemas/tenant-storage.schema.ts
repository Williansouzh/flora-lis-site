import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type TenantStorageDocument = HydratedDocument<TenantStorage>;

/**
 * Contador persistido de bytes de mídia usados por loja.
 *
 * Substitui o cálculo O(n) que listava TODOS os objetos do prefixo do tenant a
 * cada upload. O contador é incrementado atomicamente na reserva e batido com a
 * realidade só uma vez (seed lazy): como imagens individuais nunca são
 * removidas (só o purge da loja apaga tudo), `usedBytes` cresce exatamente pelo
 * tamanho de cada upload — sem divergir do storage.
 *
 * `initialized` distingue "loja nova, contador zerado" de "contador ainda não
 * semeado a partir da mídia pré-existente".
 */
@Schema({
  collection: 'tenant_storage',
  timestamps: true,
})
export class TenantStorage {
  @Prop({ required: true, min: 0, default: 0 })
  usedBytes: number;

  @Prop({ required: true, default: false })
  initialized: boolean;
}

export const TenantStorageSchema = SchemaFactory.createForClass(TenantStorage);
// Um documento por loja; o índice único também resolve a corrida do seed.
tenantScoped(TenantStorageSchema, { indexTenantId: false });
TenantStorageSchema.index({ tenantId: 1 }, { unique: true });
