import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { TransactionRunner } from 'src/common/transaction.runner';
import type { AuthenticatedUser } from 'src/common/roles';
import { ProductsRepository } from '../products/products.repository';
import { StockService, type SaleEntry } from '../stock/stock.service';
import { StockReservationService } from '../stock/stock-reservation.service';
import { InventorySourceService } from '../stock/inventory-source.service';
import { AuditService } from '../audit/audit.service';
import { CashSessionsService } from '../cash-sessions/cash-sessions.service';
import { CreatePosSaleDto } from './dto/create-pos-sale.dto';
import { OrderDocument, OrderItem } from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';
import { FiscalService } from '../fiscal/fiscal.service';
import { FiscalProfileService } from '../fiscal/fiscal-profile.service';
import { FinanceService } from '../finance/finance.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import type { ProductVariant } from '../products/schemas/product.schema';
import { OrderSnapshotService } from './order-snapshot.service';

/**
 * Venda no balcão (PDV não fiscal). É um checkout enxuto: sem entrega, cupom ou
 * gateway — o pagamento (dinheiro/Pix/cartão) é confirmado na hora pelo
 * operador. Reusa o mesmo núcleo atômico do checkout online (preço server-side +
 * débito de estoque em transação) e registra o movimento no ledger na mesma
 * transação. Diferente do online, NÃO dispara notificação: venda de balcão é
 * silenciosa.
 */
@Injectable()
export class PosSaleService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly stock: StockService,
    private readonly reservations: StockReservationService,
    private readonly inventorySource: InventorySourceService,
    private readonly tx: TransactionRunner,
    private readonly audit: AuditService,
    private readonly cashSessions: CashSessionsService,
    private readonly fiscal: FiscalService,
    private readonly fiscalProfiles: FiscalProfileService,
    private readonly finance: FinanceService,
    private readonly outbox: OutboxRepository,
    private readonly snapshots: OrderSnapshotService,
  ) {}

  async create(
    dto: CreatePosSaleDto,
    operator: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    const resolved = await Promise.all(
      dto.items.map(async (requested) => ({
        requested,
        product: await this.products.findById(requested.productId),
      })),
    );

    const items: OrderItem[] = [];
    let subtotal = 0;
    let total = 0;

    for (const { requested, product } of resolved) {
      if (!product || !product.isActive) {
        throw new ConflictException(
          `Produto indisponível: ${requested.productId}.`,
        );
      }
      let listPrice = product.price;
      let effective = product.discountPrice ?? product.price;
      let variantLabel: string | null = null;
      let variantId: string | null = null;
      let sku: string | null = product.sku || null;
      let selectedVariant: ProductVariant | null = null;
      if (requested.variantLabel) {
        const variant = product.variants?.find(
          (v) => v.label === requested.variantLabel,
        );
        if (!variant) {
          throw new ConflictException(
            `Variação indisponível: ${product.name} (${requested.variantLabel}).`,
          );
        }
        listPrice = variant.price;
        effective = variant.price;
        variantLabel = variant.label;
        variantId = variant.id;
        sku = (variant.sku ?? product.sku) || null;
        selectedVariant = variant;
      } else if (product.variants?.length) {
        throw new BadRequestException(
          `Selecione uma variação para "${product.name}".`,
        );
      }
      if ((product.stock ?? 0) < requested.quantity) {
        throw new ConflictException(
          `Estoque insuficiente para ${product.name}.`,
        );
      }
      subtotal += listPrice * requested.quantity;
      total += effective * requested.quantity;
      const compositionSnapshot = await this.snapshots.composition(
        selectedVariant,
      );
      items.push({
        productId: product.id,
        name: product.name,
        variantLabel,
        variantId,
        sku,
        unitPrice: effective,
        unitCost: product.cost ?? 0,
        quantity: requested.quantity,
        pricingSnapshot: this.snapshots.pricing(listPrice, effective),
        compositionSnapshot,
      });
    }

    const discount = Math.max(0, dto.discount ?? 0);
    if (discount > total) {
      throw new BadRequestException('Desconto maior que o valor dos itens.');
    }
    const grandTotal = total - discount;

    const paid = dto.payments.reduce((sum, p) => sum + p.amount, 0);
    if (paid !== grandTotal) {
      throw new BadRequestException(
        `A soma das formas de pagamento (${paid}) não bate com o total (${grandTotal}).`,
      );
    }

    const paymentMethod =
      dto.payments.length === 1 ? dto.payments[0].method : 'multiplo';

    // Se o operador tem um caixa aberto, a venda em dinheiro entra na
    // conferência dele. Sem caixa aberto, a venda ocorre mesmo assim (null).
    const cashSessionId = await this.cashSessions.currentSessionIdFor(
      operator.sub,
    );

    const order = await this.tx.run(async (session) => {
      const debited: { id: string; quantity: number }[] = [];
      const saleEntries: SaleEntry[] = [];
      try {
        for (const { requested, product } of resolved) {
          // Mesmo adaptador do checkout: em `product` o campo legado guarda a
          // venda; em `balance` ele é espelho e a reserva guarda.
          const debit = await this.inventorySource.debitForSale(
            {
              productId: requested.productId,
              productName: product?.name ?? requested.productId,
              quantity: requested.quantity,
            },
            session,
          );
          if (!debit) {
            throw new ConflictException(
              `Estoque insuficiente para ${product?.name ?? requested.productId}.`,
            );
          }
          debited.push({ id: requested.productId, quantity: requested.quantity });
          saleEntries.push({
            productId: requested.productId,
            productName: product?.name ?? requested.productId,
            quantity: requested.quantity,
            resultingStock: debit.resultingStock,
          });
        }

        const created = await this.repo.create(
          {
            items,
            snapshotVersion: 'order-snapshot/v1',
            promiseSnapshotVersion: null,
            subtotal,
            discount: subtotal - total + discount,
            giftCardFee: 0,
            deliveryFee: 0,
            total: grandTotal,
            customerName: dto.customerName?.trim() || 'Consumidor',
            // `customerPhone` é obrigatório no schema compartilhado com o
            // checkout online. No balcão, porém, identificar o consumidor é
            // opcional; string vazia também falha no `required` do Mongoose.
            customerPhone: dto.customerPhone?.trim() || 'Não informado',
            customerEmail: null,
            deliveryMethod: 'retirada',
            address: null,
            pickupPoint: null,
            giftCard: null,
            extraFields: dto.extraFields ?? [],
            deliveryDate: null,
            deliveryTimeWindow: null,
            paymentMethod,
            paymentStatus: 'approved',
            paymentInitializationStatus: 'ready',
            status: 'entregue',
            origin: 'pdv',
            operatorId: operator.sub,
            cashSessionId,
            payments: dto.payments.map((p) => ({ method: p.method, amount: p.amount })),
            accessToken: randomUUID(),
            publicAccessExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
            pixCode: '',
            gatewayPaymentId: null,
            customerId: null,
          },
          session,
        );

        /*
         * Com a projeção mandando (D-012), a venda de balcão também reserva:
         * é a reserva que enxerga o disponível real e recusa a venda, e o
         * `recordSales` abaixo a transforma na saída — sem aplicar o delta
         * duas vezes.
         */
        const guardsWithBalance = await this.inventorySource.guardsWithBalance();
        for (const [index, entry] of guardsWithBalance ? saleEntries.entries() : []) {
          const reserved = await this.reservations.reserveForOrder(
            {
              orderId: created.id as string,
              index,
              productId: entry.productId,
              productName: entry.productName,
              quantity: entry.quantity,
              resultingStock: entry.resultingStock,
            },
            session,
          );
          await this.inventorySource.assertReservation(reserved, entry.productName);
        }

        // Ledger na MESMA transação (o online faz isso via outbox/worker; aqui,
        // por ser síncrono e sem notificação, gravamos direto).
        await this.stock.recordSales(created.id, saleEntries, session);
        await this.outbox.enqueue(
          {
            type: 'order.placed',
            aggregateId: created.id,
            deduplicationKey: `order.placed:${created.id}:v1`,
            payload: this.snapshots.placedPayload(created.id, items, {
                total: created.total,
                origin: created.origin,
              }),
          },
          session,
        );
        return created;
      } catch (err) {
        if (!session) {
          await Promise.all(
            debited.map((d) => this.products.decrementStock(d.id, -d.quantity)),
          );
        }
        throw err;
      }
    });

    await this.audit.record({
      action: 'pos.sale',
      actor: operator,
      ip,
      entity: 'order',
      entityId: order.id as string,
      summary: `Venda no balcão: ${items.length} item(ns), total ${grandTotal} centavos (${paymentMethod}).`,
    });

    await this.finance.ensureOrderReceivable(order);

    const fiscalProfile = await this.fiscalProfiles.get();
    const shouldEmit = dto.fiscal ?? Boolean(
      fiscalProfile.allowed &&
      fiscalProfile.profile &&
      (fiscalProfile.profile as Record<string, unknown>).pdvFiscalDefault,
    );
    if (shouldEmit) {
      await this.fiscal.request(
        order.id,
        dto.buyerCnpj ? 'nfe' : 'nfce',
        dto.buyerCnpj,
      );
    }

    return order;
  }
}
