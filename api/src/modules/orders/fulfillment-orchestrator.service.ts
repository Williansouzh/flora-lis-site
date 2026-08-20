import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from 'src/common/roles';
import { FulfillmentService } from '../fulfillment/fulfillment.service';
import type {
  FulfillmentDocument,
  FulfillmentState,
} from '../fulfillment/schemas/fulfillment.schema';
import { ORDER_STATUS_BY_FULFILLMENT_STATE } from '../fulfillment/fulfillment-states';
import { OrderStatusService } from './order-status.service';
import type { OrderStatus } from './schemas/order.schema';

export interface FulfillmentTransitionInput {
  targetState: FulfillmentState;
  expectedState?: FulfillmentState;
  idempotencyKey: string;
  reason?: string;
  courier?: string;
  trackingCode?: string;
}

/**
 * Ponte entre execução e venda enquanto o `Order` continua sendo a leitura
 * oficial (D-006).
 *
 * Os dois eixos andam juntos, mas cada projeção é **idempotente e sem volta**:
 * quem move a execução projeta no pedido e não reprojeta; quem move o pedido
 * sincroniza a execução e para por ali. Sem essa regra, os dois lados ficariam
 * se empurrando em círculo.
 */
@Injectable()
export class FulfillmentOrchestratorService {
  private readonly logger = new Logger(FulfillmentOrchestratorService.name);

  constructor(
    private readonly fulfillments: FulfillmentService,
    private readonly orderStatus: OrderStatusService,
  ) {}

  list(state?: FulfillmentState) {
    return this.fulfillments.list(state);
  }

  async report(id: string) {
    const fulfillment = await this.fulfillments.findById(id);
    if (!fulfillment) throw new NotFoundException('Execução não encontrada.');
    return {
      fulfillment,
      deliveryTasks: await this.fulfillments.listTasks(id),
    };
  }

  /** Comando administrativo: move a execução e projeta no pedido. */
  async transition(
    id: string,
    input: FulfillmentTransitionInput,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<FulfillmentDocument> {
    const fulfillment = await this.fulfillments.transition(id, {
      ...input,
      actorType: 'user',
      actorId: actor.sub,
      actorRole: actor.role,
    });

    const orderStatus = ORDER_STATUS_BY_FULFILLMENT_STATE[
      input.targetState
    ] as OrderStatus | undefined;
    if (!orderStatus) return fulfillment;

    await this.projectOnOrder(String(fulfillment.orderId), orderStatus, actor, ip);
    return fulfillment;
  }

  /**
   * Projeta no pedido pelo caminho legado, sem `expectedState`: quem manda na
   * ordem é a execução, e o comando explícito exigiria conhecer o estado atual
   * da venda — que pode estar em qualquer ponto válido antes deste.
   */
  private async projectOnOrder(
    orderId: string,
    status: OrderStatus,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<void> {
    try {
      await this.orderStatus.updateStatus(orderId, status, actor, ip);
    } catch (err) {
      // O pedido pode já estar adiante (outro operador). A execução é fato:
      // ela não volta atrás só porque a projeção não coube.
      this.logger.warn(
        `Execução do pedido ${orderId}: projeção para "${status}" recusada: ${
          err instanceof Error ? err.message : 'erro desconhecido'
        }`,
      );
    }
  }
}
