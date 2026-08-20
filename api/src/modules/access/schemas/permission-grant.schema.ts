import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { CAPABILITIES, type Capability } from 'src/common/access/capabilities';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const GRANT_EFFECTS = ['allow', 'deny'] as const;
export type GrantEffect = (typeof GRANT_EFFECTS)[number];

export type PermissionGrantDocument = HydratedDocument<PermissionGrant>;

/**
 * Ajuste de permissão de UM usuário sobre o padrão do papel dele.
 *
 * `allow` dá o que o papel não dá; `deny` tira o que ele dá. Só existe
 * registro quando alguém decidiu algo — o silêncio é o padrão do papel, e não
 * uma linha guardada para cada combinação possível.
 */
@Schema({
  collection: 'permissiongrants',
  timestamps: true,
  toJSON: baseToJSON,
})
export class PermissionGrant {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ required: true, enum: CAPABILITIES })
  capability: Capability;

  @Prop({ required: true, enum: GRANT_EFFECTS })
  effect: GrantEffect;

  /** Quem decidiu — o histórico completo fica no log de auditoria. */
  @Prop({ type: String, default: null })
  grantedBy: string | null;

  @Prop({ type: String, default: '', maxlength: 200 })
  reason: string;
}

export const PermissionGrantSchema =
  SchemaFactory.createForClass(PermissionGrant);
tenantScoped(PermissionGrantSchema);

// Uma decisão por usuário e capability: conceder de novo sobrescreve.
PermissionGrantSchema.index(
  { tenantId: 1, userId: 1, capability: 1 },
  { unique: true },
);
