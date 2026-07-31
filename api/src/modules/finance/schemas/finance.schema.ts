import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type SupplierDocument = HydratedDocument<Supplier>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Supplier {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ default: '', trim: true }) tradeName: string;
  @Prop({ default: '', trim: true }) document: string;
  @Prop({ default: '', lowercase: true, trim: true }) email: string;
  @Prop({ default: '' }) phone: string;
  @Prop({ default: '' }) contactName: string;
  @Prop({ default: '' }) address: string;
  @Prop({ default: '' }) paymentTerms: string;
  @Prop({ default: '' }) notes: string;
  @Prop({ default: true, index: true }) active: boolean;
}
export const SupplierSchema = SchemaFactory.createForClass(Supplier);
tenantScoped(SupplierSchema);
SupplierSchema.index({ tenantId: 1, name: 1 });
SupplierSchema.index(
  { tenantId: 1, document: 1 },
  { unique: true, partialFilterExpression: { document: { $gt: '' } } },
);

export type FinancialCategoryDocument = HydratedDocument<FinancialCategory>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class FinancialCategory {
  @Prop({ required: true, enum: ['payable', 'receivable', 'both'] }) direction: string;
  @Prop({ required: true }) name: string;
  @Prop({ default: '#7a2e3d' }) color: string;
  @Prop({ default: true }) active: boolean;
  @Prop({ default: '' }) systemKey: string;
}
export const FinancialCategorySchema = SchemaFactory.createForClass(FinancialCategory);
tenantScoped(FinancialCategorySchema);
FinancialCategorySchema.index({ tenantId: 1, systemKey: 1 }, {
  unique: true,
  partialFilterExpression: { systemKey: { $gt: '' } },
});

export type CashAccountDocument = HydratedDocument<CashAccount>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class CashAccount {
  @Prop({ required: true }) name: string;
  @Prop({ required: true, enum: ['cash', 'bank', 'gateway', 'other'] }) type: string;
  @Prop({ required: true, default: 0 }) openingBalance: number;
  @Prop({ default: true }) active: boolean;
  @Prop({ default: true }) includeInProjection: boolean;
  @Prop({ default: '' }) systemKey: string;
}
export const CashAccountSchema = SchemaFactory.createForClass(CashAccount);
tenantScoped(CashAccountSchema);
CashAccountSchema.index({ tenantId: 1, systemKey: 1 }, {
  unique: true,
  partialFilterExpression: { systemKey: { $gt: '' } },
});

@Schema({ _id: false })
export class FinancialOrigin {
  @Prop({ required: true, enum: ['manual', 'purchase', 'order', 'proposal', 'subscription'] })
  type: string;
  @Prop({ default: '' }) id: string;
  @Prop({ default: 1 }) installment: number;
  @Prop({ required: true }) sourceKey: string;
}
const FinancialOriginSchema = SchemaFactory.createForClass(FinancialOrigin);

export type FinancialEntryDocument = HydratedDocument<FinancialEntry>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class FinancialEntry {
  @Prop({ required: true, enum: ['payable', 'receivable'], index: true }) direction: string;
  @Prop({ required: true }) description: string;
  @Prop({ default: '' }) counterpartType: string;
  @Prop({ default: '' }) counterpartId: string;
  @Prop({ default: '' }) counterpartName: string;
  @Prop({ type: Types.ObjectId, ref: FinancialCategory.name, default: null }) categoryId: Types.ObjectId | null;
  @Prop({ required: true, type: Date }) competenceDate: Date;
  @Prop({ required: true, type: Date, default: Date.now }) issueDate: Date;
  @Prop({ required: true, type: Date, index: true }) dueDate: Date;
  @Prop({ required: true, min: 1 }) originalAmount: number;
  @Prop({ default: 0, min: 0 }) discountAmount: number;
  @Prop({ default: 0, min: 0 }) interestAmount: number;
  @Prop({ default: 0, min: 0 }) fineAmount: number;
  @Prop({ required: true, min: 0 }) netAmount: number;
  @Prop({ default: 0, min: 0 }) settledAmount: number;
  @Prop({ required: true, min: 0 }) openAmount: number;
  @Prop({ required: true, enum: ['scheduled', 'partial', 'settled', 'overdue', 'canceled'], index: true })
  status: string;
  @Prop({ type: FinancialOriginSchema, required: true }) origin: FinancialOrigin;
  @Prop({ default: '' }) notes: string;
  @Prop({ default: '' }) createdBy: string;
  @Prop({ type: Date, default: null }) canceledAt: Date | null;
  @Prop({ default: '' }) cancellationReason: string;
}
export const FinancialEntrySchema = SchemaFactory.createForClass(FinancialEntry);
tenantScoped(FinancialEntrySchema);
FinancialEntrySchema.index({ tenantId: 1, direction: 1, status: 1, dueDate: 1 });
FinancialEntrySchema.index({ tenantId: 1, 'origin.sourceKey': 1 }, { unique: true });

export type FinancialSettlementDocument = HydratedDocument<FinancialSettlement>;
@Schema({ timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class FinancialSettlement {
  @Prop({ type: Types.ObjectId, ref: FinancialEntry.name, required: true, index: true }) entryId: Types.ObjectId;
  @Prop({ required: true, enum: ['settlement', 'reversal'] }) type: string;
  @Prop({ required: true, min: 1 }) amount: number;
  @Prop({ required: true, type: Date }) occurredAt: Date;
  @Prop({ type: Types.ObjectId, ref: CashAccount.name, required: true }) cashAccountId: Types.ObjectId;
  @Prop({ required: true }) paymentMethod: string;
  @Prop({ default: '' }) provider: string;
  @Prop({ default: '' }) providerReference: string;
  @Prop({ default: '' }) cashSessionId: string;
  @Prop({ required: true }) sourceKey: string;
  @Prop({ type: Types.ObjectId, ref: FinancialSettlement.name, default: null }) reversedSettlementId: Types.ObjectId | null;
  @Prop({ default: '' }) note: string;
  @Prop({ default: '' }) createdBy: string;
}
export const FinancialSettlementSchema = SchemaFactory.createForClass(FinancialSettlement);
tenantScoped(FinancialSettlementSchema);
FinancialSettlementSchema.index({ tenantId: 1, sourceKey: 1 }, { unique: true });
FinancialSettlementSchema.index({ tenantId: 1, cashAccountId: 1, occurredAt: 1 });

@Schema({ _id: false })
export class PurchaseItem {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true }) productId: Types.ObjectId;
  @Prop({ required: true }) productName: string;
  @Prop({ required: true, min: 1 }) orderedQuantity: number;
  @Prop({ default: 0, min: 0 }) receivedQuantity: number;
  @Prop({ required: true, min: 0 }) unitCost: number;
  @Prop({ type: Date, default: null }) expiresAt: Date | null;
}
const PurchaseItemSchema = SchemaFactory.createForClass(PurchaseItem);

@Schema({ _id: false })
export class PurchaseInstallment {
  @Prop({ required: true }) installment: number;
  @Prop({ required: true, type: Date }) dueDate: Date;
  @Prop({ required: true, min: 1 }) amount: number;
}
const PurchaseInstallmentSchema = SchemaFactory.createForClass(PurchaseInstallment);

export type PurchaseOrderDocument = HydratedDocument<PurchaseOrder>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class PurchaseOrder {
  @Prop({ required: true }) number: string;
  @Prop({ type: Types.ObjectId, ref: Supplier.name, required: true }) supplierId: Types.ObjectId;
  @Prop({ required: true }) supplierName: string;
  @Prop({ required: true, enum: ['draft', 'ordered', 'partially_received', 'received', 'canceled'], index: true })
  status: string;
  @Prop({ type: Date, default: null }) orderedAt: Date | null;
  @Prop({ type: Date, default: null }) expectedAt: Date | null;
  @Prop({ type: [PurchaseItemSchema], default: [] }) items: PurchaseItem[];
  @Prop({ default: 0, min: 0 }) freightAmount: number;
  @Prop({ default: 0, min: 0 }) discountAmount: number;
  @Prop({ required: true, min: 1 }) total: number;
  @Prop({ type: [PurchaseInstallmentSchema], default: [] }) paymentPlan: PurchaseInstallment[];
  @Prop({ type: [Types.ObjectId], default: [] }) payableEntryIds: Types.ObjectId[];
  @Prop({ default: '' }) notes: string;
  @Prop({ default: '' }) createdBy: string;
}
export const PurchaseOrderSchema = SchemaFactory.createForClass(PurchaseOrder);
tenantScoped(PurchaseOrderSchema);
PurchaseOrderSchema.index({ tenantId: 1, number: 1 }, { unique: true });
