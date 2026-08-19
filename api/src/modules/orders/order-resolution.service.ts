import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { MercadoPagoService } from '../payments/mercadopago.service';
import { PaymentLedgerService } from '../payments/payment-ledger.service';
import { SettingsService } from '../settings/settings.service';
import { StockService } from '../stock/stock.service';
import { OrdersRepository } from './orders.repository';
import { OrderDocument, RefundMethod } from './schemas/order.schema';

export interface PartialRefundInput {
  /** Valor a reembolsar em centavos. */
  amount: number;
  reason: string;
  /** Itens devolvidos (subconjunto do pedido). Vazio = reembolso de cortesia. */
  items?: { productId: string; quantity: number }[];
  /** Se os itens devolvidos voltam ao estoque (falso p/ item danificado). */
  restock?: boolean;
}

export interface SubstitutionInput {
  originalProductId: string;
  substituteProductId: string;
  quantity: number;
  reason: string;
  /** Se o item original retorna ao estoque (falso se estava indisponível). */
  restockOriginal?: boolean;
}

/**
 * Ajustes pós-venda: devolução (reembolso parcial + retorno ao estoque) e
 * substituição de item. Operador-iniciado e SÍNCRONO — ao contrário da saga de
 * cancelamento (assíncrona/resiliente), aqui o erro sobe direto para quem
 * clicou. Cada operação vira um registro append-only em `order.resolutions`; os
 * `items` originais do pedido nunca são mutados (integridade fiscal da venda).
 */
@Injectable()
export class OrderResolutionService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly mp: MercadoPagoService,
    private readonly settings: SettingsService,
    private readonly stock: StockService,
    private readonly audit: AuditService,
    private readonly ledger: PaymentLedgerService,
  ) {}

  /** Reembolso parcial (gateway quando MP; senão registrado como manual). */
  async refund(
    id: string,
    input: PartialRefundInput,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    const order = await this.load(id);

    if ((order.paymentStatus ?? 'pending') !== 'approved') {
      throw new ConflictException(
        'Só é possível reembolsar um pedido com pagamento aprovado.',
      );
    }
    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      throw new BadRequestException('Informe um valor de reembolso válido.');
    }
    const remaining = order.total - order.refundedAmount;
    if (input.amount > remaining) {
      throw new BadRequestException(
        `Valor acima do disponível para reembolso (restam ${remaining} centavos).`,
      );
    }

    // Itens devolvidos precisam existir no pedido, com quantidade ≤ vendida.
    const returned = this.resolveReturnedItems(order, input.items ?? []);

    // Reserva ANTES do gateway: fecha a janela de dois reembolsos concorrentes
    // ultrapassarem o total. Se o gateway recusar, devolve a reserva.
    const reserved = await this.repo.reserveRefundAmount(id, input.amount);
    if (!reserved) {
      throw new ConflictException(
        'O reembolso excederia o total do pedido. Atualize e tente de novo.',
      );
    }

    let gatewayRefundId: string | null = null;
    const useGateway =
      order.paymentRail === 'mercadopago' && !!order.gatewayPaymentId;
    // Pix manual / sem gateway: o dinheiro volta pela loja; o sistema apenas
    // registra a devolução para conciliação.
    const method: RefundMethod = useGateway ? 'gateway' : 'manual';
    // Ledger best-effort, aberto antes da chamada externa: a devolução fica
    // registrada mesmo quando o gateway recusa.
    const ledgerRefund = await this.ledger.requestRefund({
      orderId: id,
      amount: input.amount,
      scope: 'partial',
      method,
      actor,
      reason: input.reason,
      idempotencyKey: `order-resolution:${id}:${reserved.refundedAmount}`,
    });
    try {
      if (useGateway) {
        const token = await this.settings.getMercadoPagoAccessToken();
        if (!token) throw new Error('Token do Mercado Pago não configurado.');
        const refund = await this.mp.refundPaymentPartial(
          token,
          order.gatewayPaymentId!,
          input.amount,
          `refund-partial-${id}-${reserved.refundedAmount}`,
        );
        gatewayRefundId = refund.refundId;
      }
    } catch (err) {
      await this.repo.releaseRefundAmount(id, input.amount);
      const message = this.safeError(err);
      await this.ledger.failRefund(ledgerRefund, message);
      throw new BadGatewayException(`Reembolso não confirmado: ${message}`);
    }
    await this.ledger.completeRefund(ledgerRefund, gatewayRefundId);

    const restocked =
      input.restock === true && returned.length > 0
        ? await this.restockItems(id, returned, actor.email, 'Devolução')
        : false;

    const updated = await this.repo.pushResolution(id, {
      type: 'refund',
      reason: input.reason,
      amount: input.amount,
      method,
      gatewayRefundId,
      items: returned,
      substitute: null,
      restocked,
      createdBy: actor.email,
      createdAt: new Date(),
    });
    if (!updated) throw new NotFoundException('Pedido não encontrado.');

    await this.audit.record({
      action: 'order.refund_partial',
      actor,
      ip,
      entity: 'order',
      entityId: id,
      changedFields: ['refundedAmount', 'resolutions'],
      summary: `Pedido de ${order.customerName}: reembolso ${
        method === 'gateway' ? 'via gateway' : 'manual'
      } de ${input.amount} centavos (${input.reason}).`,
    });
    return updated;
  }

  /** Substituição de item: baixa o substituto, opcionalmente devolve o original. */
  async substitute(
    id: string,
    input: SubstitutionInput,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    const order = await this.load(id);

    const original = order.items.find(
      (item) => item.productId === input.originalProductId,
    );
    if (!original) {
      throw new BadRequestException('O item original não está neste pedido.');
    }
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new BadRequestException('Informe uma quantidade válida.');
    }
    if (input.quantity > original.quantity) {
      throw new BadRequestException(
        'Quantidade de substituição maior que a vendida.',
      );
    }
    if (input.substituteProductId === input.originalProductId) {
      throw new BadRequestException('O substituto deve ser um produto diferente.');
    }

    // Baixa o substituto PRIMEIRO: se faltar estoque, aborta antes de mexer no
    // resto (StockService lança 400/404 conforme o caso).
    const { product: substitute } = await this.stock.adjust(
      input.substituteProductId,
      -input.quantity,
      `Substituição no pedido ${id}`,
      actor.email,
    );

    const restocked =
      input.restockOriginal === true
        ? await this.restockItems(
            id,
            [
              {
                productId: original.productId,
                name: original.name,
                quantity: input.quantity,
              },
            ],
            actor.email,
            'Substituição (retorno)',
          )
        : false;

    const updated = await this.repo.pushResolution(id, {
      type: 'substitution',
      reason: input.reason,
      amount: 0,
      method: null,
      gatewayRefundId: null,
      items: [
        {
          productId: original.productId,
          name: original.name,
          quantity: input.quantity,
        },
      ],
      substitute: {
        productId: input.substituteProductId,
        name: substitute.name,
        quantity: input.quantity,
      },
      restocked,
      createdBy: actor.email,
      createdAt: new Date(),
    });
    if (!updated) throw new NotFoundException('Pedido não encontrado.');

    await this.audit.record({
      action: 'order.substitution',
      actor,
      ip,
      entity: 'order',
      entityId: id,
      changedFields: ['resolutions'],
      summary: `Pedido de ${order.customerName}: ${original.name} → ${substitute.name} (${input.quantity}× — ${input.reason}).`,
    });
    return updated;
  }

  private async load(id: string): Promise<OrderDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    const order = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    return order;
  }

  /** Valida os itens devolvidos contra o pedido e resolve seus nomes. */
  private resolveReturnedItems(
    order: OrderDocument,
    items: { productId: string; quantity: number }[],
  ): { productId: string; name: string; quantity: number }[] {
    return items.map((entry) => {
      const sold = order.items.find(
        (item) => item.productId === entry.productId,
      );
      if (!sold) {
        throw new BadRequestException(
          'Um dos itens devolvidos não está no pedido.',
        );
      }
      if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) {
        throw new BadRequestException('Quantidade devolvida inválida.');
      }
      if (entry.quantity > sold.quantity) {
        throw new BadRequestException(
          `Quantidade devolvida de "${sold.name}" maior que a vendida.`,
        );
      }
      return { productId: sold.productId, name: sold.name, quantity: entry.quantity };
    });
  }

  /**
   * Retorna itens ao estoque (best-effort). Se uma reposição falhar, a
   * resolução ainda é registrada como NÃO reestocada — o dinheiro/troca já
   * aconteceu; o operador ajusta o estoque manualmente.
   */
  private async restockItems(
    orderId: string,
    items: { productId: string; name: string; quantity: number }[],
    by: string,
    note: string,
  ): Promise<boolean> {
    for (const item of items) {
      try {
        await this.stock.restock(
          item.productId,
          item.quantity,
          `${note} — pedido ${orderId}`,
          by,
        );
      } catch {
        return false;
      }
    }
    return true;
  }

  private safeError(err: unknown): string {
    const message =
      err instanceof Error ? err.message : 'Erro desconhecido no reembolso.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 300);
  }
}
