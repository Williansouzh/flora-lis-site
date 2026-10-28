import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const OUTBOX_EVENT_TYPES = [
  'order.created',
  'order.placed',
  'order.status_changed',
  'order.state-transitioned',
  'fiscal.emit',
  'catalog.variant.created',
  'catalog.variant.updated',
  'catalog.variant.disabled',
  'catalog.variant.inventory-linked',
  'catalog.category.created',
  'catalog.category.updated',
  'catalog.category.disabled',
  'catalog.category.deleted',
  'catalog.collection.created',
  'catalog.collection.updated',
  'catalog.collection.disabled',
  'catalog.collection.deleted',
  'catalog.collection.membership-changed',
  'inventory.item.created',
  'inventory.item.updated',
  'inventory.item.disabled',
  'composition.created',
  'composition.version.published',
  'composition.archived',
  'payment.intent.created',
  'payment.pending',
  'payment.paid',
  'payment.failed',
  'refund.requested',
  'refund.completed',
  'refund.failed',
  'payment.confirmed-manually',
  'payment.reconciliation-required',
  'inventory.balance.changed',
  'inventory.reconciliation.completed',
  'inventory.discrepancy.detected',
  'inventory.reservation.created',
  'inventory.reservation.committed',
  'inventory.reservation.released',
  'inventory.reservation.expired',
  'inventory.lot.consumed',
  'inventory.allocation.failed',
  'delivery.slot.reserved',
  'delivery.slot.released',
  'delivery.slot.capacity-changed',
  'delivery.blackout.created',
  'delivery.promise.quoted',
  'delivery.promise.accepted',
  'delivery.promise.expired',
  'availability.quote.failed',
  'checkout.started',
  'checkout.completed',
  'checkout.failed',
  'fulfillment.created',
  'fulfillment.scheduled',
  'fulfillment.dispatched',
  'fulfillment.delivered',
  'fulfillment.failed',
  'fulfillment.cancelled',
  'assembly.planned',
  'assembly.allocated',
  'assembly.started',
  'assembly.ready',
  'assembly.blocked',
  'assembly.cancelled',
  'material.consumed',
  'waste.recorded',
  'assembly.yield-calculated',
  'substitution.proposed',
  'substitution.approved',
  'substitution.rejected',
  'substitution.applied',
  'bouquet-preview.sent',
  'bouquet-preview.approved',
  'bouquet-preview.changes-requested',
  'bouquet-preview.expired',
  'bouquet-preview.released',
  'custom-quote.published',
  'custom-quote.accepted',
  'custom-quote.rejected',
  'custom-quote.expired',
  'custom-quote.converted',
  'notification.delivered',
  'notification.failed',
  'webhook.dead-lettered',
  'conversation.started',
  'conversation.handed-off',
  'access.role.updated',
  'access.permission-granted',
  'access.permission-revoked',
  'purchase-order.sent',
  'purchase-order.received',
  'goods.received',
  'inventory.source-of-truth.switched',
] as const;
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_STATES = [
  'pending',
  'processing',
  'processed',
  'failed',
] as const;
export type OutboxState = (typeof OUTBOX_STATES)[number];

export type OutboxEventDocument = HydratedDocument<OutboxEvent>;

/**
 * Transactional outbox por tenant. O payload contém somente referências e
 * snapshots operacionais mínimos; PII do cliente continua apenas no pedido.
 */
@Schema({
  collection: 'outboxevents',
  timestamps: true,
  toJSON: baseToJSON,
})
export class OutboxEvent {
  @Prop({ required: true, enum: OUTBOX_EVENT_TYPES })
  type: OutboxEventType;

  @Prop({ required: true })
  aggregateId: string;

  @Prop({ required: true })
  deduplicationKey: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true, default: {} })
  payload: Record<string, unknown>;

  @Prop({ required: true, enum: OUTBOX_STATES, default: 'pending' })
  state: OutboxState;

  @Prop({ required: true, min: 0, default: 0 })
  attempts: number;

  @Prop({ type: [String], default: [] })
  completedSteps: string[];

  @Prop({ type: Date, default: Date.now })
  nextAttemptAt: Date;

  @Prop({ type: Date, default: null })
  leaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  processedAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 500 })
  lastError: string;
}

export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);
tenantScoped(OutboxEventSchema);

OutboxEventSchema.index(
  { tenantId: 1, deduplicationKey: 1 },
  { unique: true },
);
OutboxEventSchema.index({
  tenantId: 1,
  state: 1,
  nextAttemptAt: 1,
  leaseUntil: 1,
});
OutboxEventSchema.index(
  { processedAt: 1 },
  {
    expireAfterSeconds: 30 * 24 * 60 * 60,
    partialFilterExpression: { processedAt: { $type: 'date' } },
  },
);
