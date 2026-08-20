import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import {
  SubstitutionConsentController,
  SubstitutionPolicyController,
} from './substitution.controller';
import { SubstitutionRepository } from './substitution.repository';
import { SubstitutionService } from './substitution.service';
import {
  SubstitutionPolicy,
  SubstitutionPolicySchema,
} from './schemas/substitution-policy.schema';
import {
  SubstitutionProposal,
  SubstitutionProposalSchema,
} from './schemas/substitution-proposal.schema';

/**
 * Política e consentimento de substituição. Não conhece pedidos: aplicar a
 * troca (e registrar a resolução no pedido) é do lado de Sales, que é quem
 * pode escrever no histórico da venda.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SubstitutionPolicy.name, schema: SubstitutionPolicySchema },
      { name: SubstitutionProposal.name, schema: SubstitutionProposalSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
  ],
  controllers: [SubstitutionConsentController, SubstitutionPolicyController],
  providers: [SubstitutionService, SubstitutionRepository, OutboxRepository],
  exports: [SubstitutionService],
})
export class SubstitutionModule {}
