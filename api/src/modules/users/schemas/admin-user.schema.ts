import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export const ADMIN_ROLE_VALUES = ['master', 'gerente'] as const;
export type AdminRole = (typeof ADMIN_ROLE_VALUES)[number];

export type AdminUserDocument = HydratedDocument<AdminUser>;

/** Usuário do painel administrativo. `passwordHash` nunca é serializado. */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class AdminUser {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ required: true, enum: ADMIN_ROLE_VALUES, default: 'gerente' })
  role: AdminRole;
}

export const AdminUserSchema = SchemaFactory.createForClass(AdminUser);
