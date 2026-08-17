import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const STATE_TRANSITION_ACTOR_TYPES = [
  'user',
  'system',
  'integration',
] as const;
export type StateTransitionActorType =
  (typeof STATE_TRANSITION_ACTOR_TYPES)[number];

export type StateTransitionDocument = HydratedDocument<StateTransition>;

/**
 * Fato append-only de uma transição aceita. A coleção é transversal para que
 * Payment, Production e Fulfillment possam adotar o mesmo contrato sem
 * compartilhar suas tabelas de estados.
 */
@Schema({
  collection: 'statetransitions',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class StateTransition {
  @Prop({ required: true })
  aggregateType: string;

  @Prop({ required: true })
  aggregateId: string;

  @Prop({ required: true })
  fromState: string;

  @Prop({ required: true })
  toState: string;

  @Prop({ type: String, default: null })
  expectedState: string | null;

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, default: 'state-transition/v1' })
  commandVersion: 'state-transition/v1';

  @Prop({ required: true, enum: STATE_TRANSITION_ACTOR_TYPES })
  actorType: StateTransitionActorType;

  @Prop({ default: '' })
  actorId: string;

  @Prop({ default: '' })
  actorRole: string;

  @Prop({ default: '', maxlength: 300 })
  reason: string;

  @Prop({ default: '', maxlength: 120 })
  correlationId: string;

  createdAt: Date;
}

export const StateTransitionSchema =
  SchemaFactory.createForClass(StateTransition);
tenantScoped(StateTransitionSchema);
StateTransitionSchema.index(
  { tenantId: 1, aggregateType: 1, aggregateId: 1, idempotencyKey: 1 },
  { unique: true },
);
StateTransitionSchema.index({
  tenantId: 1,
  aggregateType: 1,
  aggregateId: 1,
  createdAt: 1,
});
