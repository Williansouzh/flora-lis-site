import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import { SubstitutionService } from '../substitution/substitution.service';
import type { SubstitutionProposalDocument } from '../substitution/schemas/substitution-proposal.schema';
import { OrdersRepository } from './orders.repository';

export interface ProposeInput {
  orderId: string;
  orderItemIndex: number;
  jobId?: string;
  originalInventoryItemId: string;
  substituteInventoryItemId: string;
  quantity: number;
  costDelta: number;
  reason: string;
  idempotencyKey: string;
}

/**
 * Liga a política de substituição ao pedido (D-015).
 *
 * A proposta precisa do que só o pedido sabe — o que o comprador autorizou e
 * quanto vale o item —, e a aplicação precisa escrever no histórico da venda.
 * Por isso a composição vive aqui, do lado de Sales, e o módulo de
 * substituição continua sem conhecer pedidos.
 */
@Injectable()
export class SubstitutionOrchestratorService {
  constructor(
    private readonly orders: OrdersRepository,
    private readonly substitutions: SubstitutionService,
    private readonly items: InventoryItemsRepository,
    private readonly audit: AuditService,
  ) {}

  async propose(input: ProposeInput, actor: AuthenticatedUser, ip?: string) {
    const order = await this.orders.findById(input.orderId);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    const item = order.items[input.orderItemIndex];
    if (!item) {
      throw new BadRequestException('Item do pedido não encontrado.');
    }

    const result = await this.substitutions.propose({
      ...input,
      jobId: input.jobId ?? null,
      itemValue: item.unitPrice * item.quantity,
      orderMode: order.substitutionMode,
    });

    await this.audit.record({
      action: 'order.substitution',
      actor,
      ip,
      entity: 'order',
      entityId: input.orderId,
      changedFields: ['substitutionProposal'],
      summary: `Substituição proposta para "${item.name}": ${input.reason}`,
    });
    return result;
  }

  /**
   * Aplica a troca aprovada e registra a resolução no pedido. O produto
   * vendido continua o mesmo — o que mudou foi o material dentro dele, e é
   * isso que a resolução precisa deixar escrito.
   */
  async apply(id: string, actor: AuthenticatedUser, ip?: string) {
    const applied = await this.substitutions.markApplied(id);
    const order = await this.orders.findById(String(applied.orderId));
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    const item = order.items[applied.orderItemIndex];

    const description = await this.describe(applied);
    await this.orders.pushResolution(String(applied.orderId), {
      type: 'substitution',
      reason: `Material substituído: ${description}`,
      amount: 0,
      method: null,
      gatewayRefundId: null,
      items: item
        ? [
            {
              productId: item.productId,
              name: item.name,
              quantity: item.quantity,
            },
          ]
        : [],
      // O produto entregue é o mesmo: quem trocou foi o insumo.
      substitute: null,
      restocked: false,
      createdBy: actor.email,
      createdAt: new Date(),
    });

    await this.audit.record({
      action: 'order.substitution',
      actor,
      ip,
      entity: 'order',
      entityId: String(applied.orderId),
      changedFields: ['resolutions'],
      summary: `Substituição aplicada: ${description}`,
    });
    return applied;
  }

  private async describe(
    proposal: SubstitutionProposalDocument,
  ): Promise<string> {
    const [original, substitute] = await Promise.all([
      this.items.findById(String(proposal.originalInventoryItemId)),
      this.items.findById(String(proposal.substituteInventoryItemId)),
    ]);
    const from = original?.name ?? String(proposal.originalInventoryItemId);
    const to = substitute?.name ?? String(proposal.substituteInventoryItemId);
    return `${from} → ${to} (${proposal.quantity})`;
  }
}
