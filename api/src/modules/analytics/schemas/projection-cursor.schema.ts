import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type ProjectionCursorDocument = HydratedDocument<ProjectionCursor>;

/**
 * Marca que um evento já foi projetado. É o que impede a dupla contagem
 * quando a outbox reentrega — e é o motivo de o cursor ser gravado **antes**
 * de somar: perder um contador é um erro que a reconstrução conserta; contar
 * duas vezes é um erro silencioso que ninguém percebe.
 *
 * Retenção igual à da outbox (30 dias): passado isso, nenhum evento é
 * reentregue e o cursor não tem mais o que proteger.
 */
@Schema({
  collection: 'projectioncursors',
  timestamps: true,
  toJSON: baseToJSON,
})
export class ProjectionCursor {
  /** Chave de deduplicação do evento de origem. */
  @Prop({ required: true })
  eventId: string;

  @Prop({ required: true })
  eventType: string;
}

export const ProjectionCursorSchema =
  SchemaFactory.createForClass(ProjectionCursor);
tenantScoped(ProjectionCursorSchema);

ProjectionCursorSchema.index({ tenantId: 1, eventId: 1 }, { unique: true });
ProjectionCursorSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 30 * 24 * 60 * 60 },
);
