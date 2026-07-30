import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const ADMIN_ROLE_VALUES = ['superadmin', 'master', 'gerente', 'caixa'] as const;
export type AdminRole = (typeof ADMIN_ROLE_VALUES)[number];

export type AdminUserDocument = HydratedDocument<AdminUser>;

/**
 * Usuário do painel administrativo. `passwordHash` nunca é serializado.
 * `superadmin` administra a plataforma toda (vive no tenant padrão, mas os
 * guards o autorizam em qualquer loja).
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class AdminUser {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ required: true, enum: ADMIN_ROLE_VALUES, default: 'gerente' })
  role: AdminRole;

  /** Incrementar invalida imediatamente todos os JWTs administrativos antigos. */
  @Prop({ required: true, min: 0, default: 0 })
  sessionVersion: number;

  /** Adicionado pelo plugin `tenantScoped` — declarado para tipagem. */
  tenantId: Types.ObjectId;
}

export const AdminUserSchema = SchemaFactory.createForClass(AdminUser);
tenantScoped(AdminUserSchema);

// Email único POR LOJA (o mesmo email pode administrar lojas diferentes).
AdminUserSchema.index({ tenantId: 1, email: 1 }, { unique: true });
