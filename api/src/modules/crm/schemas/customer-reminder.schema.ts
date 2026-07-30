import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type CustomerReminderDocument = HydratedDocument<CustomerReminder>;

@Schema({ timestamps: true, toJSON: baseToJSON })
export class CustomerReminder {
  @Prop({ required: true, lowercase: true, trim: true }) customerEmail: string;
  @Prop({ required: true, trim: true }) customerName: string;
  @Prop({ default: '' }) customerPhone: string;
  @Prop({ required: true, enum: ['aniversario', 'casamento', 'namoro', 'maes', 'outra'] })
  occasion: string;
  @Prop({ required: true, type: Date, index: true }) nextDate: Date;
  @Prop({ default: true }) yearly: boolean;
  @Prop({ default: '' }) notes: string;
  @Prop({ default: true, index: true }) active: boolean;
}
export const CustomerReminderSchema = SchemaFactory.createForClass(CustomerReminder);
tenantScoped(CustomerReminderSchema);
CustomerReminderSchema.index({ tenantId: 1, nextDate: 1, active: 1 });
