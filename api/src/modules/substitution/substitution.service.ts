import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { OutboxRepository } from '../outbox/outbox.repository';
import { TenantsService } from '../tenants/tenants.service';
import { SubstitutionRepository } from './substitution.repository';
import {
  SubstitutionMode,
  SubstitutionPolicyDocument,
} from './schemas/substitution-policy.schema';
import { SubstitutionProposalDocument } from './schemas/substitution-proposal.schema';

const EXPIRY_BATCH = 100;

export interface ProposeSubstitutionInput {
  orderId: string;
  orderItemIndex: number;
  jobId?: string | null;
  originalInventoryItemId: string;
  substituteInventoryItemId: string;
  quantity: number;
  /** Diferença de custo em centavos; negativo é substituto mais barato. */
  costDelta: number;
  /** Valor do item no pedido, para medir o encarecimento. */
  itemValue: number;
  orderMode: SubstitutionMode;
  reason: string;
  idempotencyKey: string;
}

export interface ProposalWithToken {
  proposal: SubstitutionProposalDocument;
  /** Token em claro; existe só nesta resposta, para compor o link. */
  consentToken: string | null;
}

/**
 * Substituição com consentimento (D-015).
 *
 * A regra que o incremento existe para garantir: **nada é aplicado sem
 * autorização válida**. Trocar rosa por lírio sem avisar é a reclamação que
 * uma floricultura leva anos para desfazer — e a pré-aprovação do comprador
 * vale até o limite de custo que a loja escreveu na política, não além.
 */
@Injectable()
export class SubstitutionService {
  private readonly logger = new Logger(SubstitutionService.name);
  private expiring = false;

  constructor(
    private readonly repo: SubstitutionRepository,
    private readonly outbox: OutboxRepository,
    private readonly tenants: TenantsService,
  ) {}

  policy(): Promise<SubstitutionPolicyDocument> {
    return this.repo.currentPolicy();
  }

  publishPolicy(
    data: Partial<SubstitutionPolicyDocument>,
  ): Promise<SubstitutionPolicyDocument> {
    return this.repo.publishPolicy(data);
  }

  listByOrder(orderId: string) {
    return this.repo.listByOrder(orderId);
  }

  listPending() {
    return this.repo.listByState('proposed');
  }

  async find(id: string): Promise<SubstitutionProposalDocument> {
    const proposal = await this.repo.findProposal(id);
    if (!proposal) throw new NotFoundException('Proposta não encontrada.');
    return proposal;
  }

  /**
   * Propõe a troca. Pedido `exact` recusa na origem; `preapproved` dentro do
   * limite de custo já nasce aprovado; o resto vira pergunta com prazo.
   */
  async propose(input: ProposeSubstitutionInput): Promise<ProposalWithToken> {
    if (input.orderMode === 'exact') {
      throw new ConflictException(
        'Este pedido foi fechado como exato: nenhuma substituição é permitida.',
      );
    }

    const policy = await this.repo.currentPolicy();
    const costDeltaPercent =
      input.itemValue > 0
        ? Number(((input.costDelta / input.itemValue) * 100).toFixed(2))
        : 0;
    const withinTolerance =
      costDeltaPercent <= policy.preapprovedCostTolerancePercent;
    const autoApproved = input.orderMode === 'preapproved' && withinTolerance;

    const token = autoApproved ? null : randomBytes(24).toString('base64url');
    const { proposal, created } = await this.repo.createProposal({
      orderId: new Types.ObjectId(input.orderId),
      orderItemIndex: input.orderItemIndex,
      jobId: input.jobId ? new Types.ObjectId(input.jobId) : null,
      originalInventoryItemId: new Types.ObjectId(input.originalInventoryItemId),
      substituteInventoryItemId: new Types.ObjectId(
        input.substituteInventoryItemId,
      ),
      quantity: input.quantity,
      costDelta: input.costDelta,
      costDeltaPercent,
      orderMode: input.orderMode,
      policyVersion: policy.version,
      state: autoApproved ? 'approved' : 'proposed',
      consentTokenHash: token ? this.hash(token) : '',
      expiresAt: autoApproved
        ? null
        : new Date(Date.now() + policy.consentWindowHours * 60 * 60_000),
      decidedAt: autoApproved ? new Date() : null,
      decidedBy: autoApproved ? 'system' : '',
      reason: input.reason.slice(0, 300),
      idempotencyKey: input.idempotencyKey,
    });

    if (created) {
      await this.publish('substitution.proposed', proposal);
      if (autoApproved) await this.publish('substitution.approved', proposal);
    }
    // O token em claro só volta na criação: depois disso, só o hash existe.
    return { proposal, consentToken: created ? token : null };
  }

  /** Resposta do comprador pelo link. O token nunca é comparado em claro. */
  async decideByToken(
    id: string,
    token: string,
    approve: boolean,
  ): Promise<SubstitutionProposalDocument> {
    const proposal = await this.find(id);
    if (proposal.state !== 'proposed') {
      throw new ConflictException('Esta proposta já foi respondida.');
    }
    if (!proposal.consentTokenHash || proposal.consentTokenHash !== this.hash(token)) {
      // Mesma resposta para token errado e para proposta sem token: quem
      // adivinha não descobre qual dos dois errou.
      throw new BadRequestException('Link de resposta inválido.');
    }
    if (proposal.expiresAt && proposal.expiresAt.getTime() <= Date.now()) {
      await this.expire(proposal);
      throw new ConflictException(
        'O prazo para responder esta proposta terminou. Fale com a loja.',
      );
    }

    const decided = await this.repo.decide(
      proposal._id as Types.ObjectId,
      approve ? 'approved' : 'rejected',
      'customer',
      proposal.reason,
    );
    if (!decided) {
      throw new ConflictException('Esta proposta já foi respondida.');
    }
    await this.publish(
      approve ? 'substitution.approved' : 'substitution.rejected',
      decided,
    );
    return decided;
  }

  /** Recusa registrada pela loja (cliente respondeu por telefone, por ex.). */
  async decideByOperator(
    id: string,
    approve: boolean,
    actor: AuthenticatedUser,
    reason: string,
  ): Promise<SubstitutionProposalDocument> {
    const proposal = await this.find(id);
    if (proposal.orderMode === 'ask_me' && approve) {
      throw new ConflictException(
        'Pedido marcado como "perguntar antes": a aprovação precisa vir do comprador.',
      );
    }
    const decided = await this.repo.decide(
      proposal._id as Types.ObjectId,
      approve ? 'approved' : 'rejected',
      actor.role,
      reason.slice(0, 300),
    );
    if (!decided) {
      throw new ConflictException('Esta proposta já foi respondida.');
    }
    await this.publish(
      approve ? 'substitution.approved' : 'substitution.rejected',
      decided,
    );
    return decided;
  }

  /**
   * Marca a proposta como aplicada. Só sai de `approved`: é aqui que a regra
   * "nenhuma aplicação sem consentimento válido" fica escrita numa única
   * escrita condicional.
   */
  async markApplied(id: string): Promise<SubstitutionProposalDocument> {
    const proposal = await this.find(id);
    const applied = await this.repo.markApplied(proposal._id as Types.ObjectId);
    if (!applied) {
      throw new ConflictException(
        `Proposta em "${proposal.state}" não pode ser aplicada: só aprovada.`,
      );
    }
    await this.publish('substitution.applied', applied);
    return applied;
  }

  /** Proposta sem resposta vence; o pedido segue como estava. */
  @Cron('*/10 * * * *')
  async expireDueProposals(): Promise<void> {
    if (this.expiring) return;
    this.expiring = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const due = await this.repo.findExpired(new Date(), EXPIRY_BATCH);
            for (const proposal of due) await this.expire(proposal);
          });
        } catch (err) {
          this.logger.error(
            `Expiração de propostas da loja ${tenant.slug}: ${
              err instanceof Error ? err.message : 'erro desconhecido'
            }`,
          );
        }
      }
    } finally {
      this.expiring = false;
    }
  }

  private async expire(
    proposal: SubstitutionProposalDocument,
  ): Promise<void> {
    const expired = await this.repo.decide(
      proposal._id as Types.ObjectId,
      'expired',
      'system',
      'prazo de resposta encerrado',
    );
    if (expired) await this.publish('substitution.rejected', expired);
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async publish(
    type:
      | 'substitution.proposed'
      | 'substitution.approved'
      | 'substitution.rejected'
      | 'substitution.applied',
    proposal: SubstitutionProposalDocument,
  ): Promise<void> {
    await this.outbox.enqueue({
      type,
      aggregateId: String(proposal._id),
      deduplicationKey: `${type}:${String(proposal._id)}`,
      payload: {
        proposalId: String(proposal._id),
        orderId: String(proposal.orderId),
        orderItemIndex: proposal.orderItemIndex,
        originalInventoryItemId: String(proposal.originalInventoryItemId),
        substituteInventoryItemId: String(proposal.substituteInventoryItemId),
        quantity: proposal.quantity,
        costDelta: proposal.costDelta,
        costDeltaPercent: proposal.costDeltaPercent,
        orderMode: proposal.orderMode,
        policyVersion: proposal.policyVersion,
        state: proposal.state,
        decidedBy: proposal.decidedBy,
      },
    });
  }
}
