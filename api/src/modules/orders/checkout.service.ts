import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { ProductsRepository } from '../products/products.repository';
import type { SaleEntry } from '../stock/stock.service';
import { StockReservationService } from '../stock/stock-reservation.service';
import { InventorySourceService } from '../stock/inventory-source.service';
import { CouponsService } from '../coupons/coupons.service';
import { PickupPointsService } from '../pickup-points/pickup-points.service';
import { SettingsService } from '../settings/settings.service';
import { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import { DeliveryCapacityService } from '../delivery-capacity/delivery-capacity.service';
import { DeliveryPromiseService } from '../delivery-capacity/delivery-promise.service';
import { FulfillmentService } from '../fulfillment/fulfillment.service';
import { ProductionService } from '../production/production.service';
import { CheckoutStrictValidator } from './checkout-strict.validator';
import { CheckoutWorkflowService } from './checkout-workflow.service';
import type { CheckoutStep } from './schemas/checkout-attempt.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import { PaymentLedgerService } from '../payments/payment-ledger.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  GiftCard,
  OrderDocument,
  OrderItem,
  PickupSnapshot,
} from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';
import { OrderLoyaltyService } from './order-loyalty.service';
import { PaymentInitializationService } from './payment-initialization.service';
import { OrderSnapshotService } from './order-snapshot.service';
import { resolveGiftCardTemplate } from './gift-card-template';
import type { ProductVariant } from '../products/schemas/product.schema';

/**
 * Orquestra UM checkout: precificação server-side, débito atômico de estoque,
 * cupom, outbox e a entrega da instrução de pagamento.
 */
@Injectable()
export class CheckoutService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly coupons: CouponsService,
    private readonly pickupPoints: PickupPointsService,
    private readonly settingsService: SettingsService,
    private readonly deliveryZones: DeliveryZonesService,
    private readonly tx: TransactionRunner,
    private readonly outbox: OutboxRepository,
    private readonly paymentInitialization: PaymentInitializationService,
    private readonly orderLoyalty: OrderLoyaltyService,
    private readonly snapshots: OrderSnapshotService,
    private readonly ledger: PaymentLedgerService,
    private readonly reservations: StockReservationService,
    private readonly inventorySource: InventorySourceService,
    private readonly deliveryCapacity: DeliveryCapacityService,
    private readonly deliveryPromises: DeliveryPromiseService,
    private readonly workflow: CheckoutWorkflowService,
    private readonly strict: CheckoutStrictValidator,
    private readonly fulfillments: FulfillmentService,
    private readonly production: ProductionService,
  ) {}

  /**
   * Cria o pedido com segurança:
   *  1. Recalcula TODOS os preços a partir do catálogo (cliente não é confiável).
   *  2. Debita o estoque de forma atômica, item a item.
   *  3. Em qualquer falha de estoque, faz rollback do que já debitou.
   * `customerId` (opcional) vincula o pedido a um cliente logado.
   */
  async create(
    dto: CreateOrderDto,
    customerId?: string,
  ): Promise<OrderDocument> {
    if (dto.items.length === 0) {
      throw new BadRequestException('O carrinho está vazio.');
    }
    if (dto.idempotencyKey) {
      const existing = await this.repo.findByIdempotencyKey(dto.idempotencyKey);
      if (existing) return this.paymentInitialization.initialize(existing, true);
    }

    const attempt = await this.workflow.start({
      idempotencyKey: dto.idempotencyKey ?? randomUUID(),
      strict: false,
      itemCount: dto.items.length,
    });
    let step: CheckoutStep = 'quote';
    try {
    // Resolve a forma de entrega ANTES de mexer no estoque (falha barata).
    const deliveryMethod = dto.deliveryMethod ?? 'entrega';
    const { address, pickupPoint } = await this.resolveFulfillment(
      deliveryMethod,
      dto,
    );

    // Configurações da loja lidas UMA vez (antes: 4 leituras separadas por
    // pedido — taxa do cartão, gateway e token). O frete pode fazer 1 leitura
    // extra encapsulada no DeliveryZonesService quando cai no fallback.
    const { settings, mercadoPagoAccessToken } =
      await this.settingsService.getCheckoutSettings();

    /*
     * Promessa de entrega (D-016): quando o comprador traz a cotação, a taxa
     * COTADA é a taxa cobrada. Sem isso, "o site mostrou R$ 15" viraria uma
     * discussão sem árbitro.
     */
    const promise = dto.deliveryPromiseId
      ? await this.deliveryPromises.load(dto.deliveryPromiseId)
      : null;
    await this.workflow.step(attempt, 'quote');
    step = 'validate';

    // Cartão (opcional) — taxa e modelo vêm das configurações do BD, nunca do
    // cliente: o navegador só diz QUAL modelo escolheu.
    const giftCard: GiftCard | null = dto.giftCard
      ? {
          message: dto.giftCard.message,
          from: dto.giftCard.from ?? '',
          to: dto.giftCard.to ?? '',
          template: resolveGiftCardTemplate(
            settings.giftCardTemplates,
            dto.giftCard.templateId,
          ),
        }
      : null;
    // Frete: zona correspondente ao CEP quando cadastrada, senão taxa padrão.
    const [giftCardFee, deliveryFee] = await Promise.all([
      Promise.resolve(giftCard ? settings.giftCardPrice : 0),
      this.resolveDeliveryFee(deliveryMethod, address, promise),
    ]);

    const items: OrderItem[] = [];
    let subtotal = 0;
    let total = 0;

    // Resolve cada item contra o catálogo (preço e disponibilidade reais).
    const resolved = await Promise.all(
      dto.items.map(async (requested) => {
        const product = await this.products.findById(requested.productId);
        return { requested, product };
      }),
    );

    for (const { requested, product } of resolved) {
      if (!product || !product.isActive) {
        throw new ConflictException(
          `Produto indisponível: ${requested.productId}.`,
        );
      }

      // Variações: o preço é o da variação escolhida (sem promoção por
      // variação). Produto com variações exige a escolha de uma.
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

    await this.strict.assert(settings.checkoutStrictWorkflow === true, {
      deliveryMethod,
      deliveryDate: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
      deliveryPromiseId: dto.deliveryPromiseId,
      availabilityQuoteIds: dto.availabilityQuoteIds,
      items: items.map((item) => ({
        variantId: item.variantId ?? null,
        quantity: item.quantity,
      })),
    });

    /*
     * Pré-checagem de disponibilidade ANTES de falar com o gateway. Não
     * substitui o débito atômico lá embaixo (duas compras simultâneas ainda
     * competem pela última unidade) — serve para não abrir cobrança no Mercado
     * Pago de um pedido que já nasce condenado por falta de estoque.
     */
    for (const { requested, product } of resolved) {
      if ((product?.stock ?? 0) < requested.quantity) {
        throw new ConflictException(
          `Estoque insuficiente para ${product?.name ?? requested.productId}.`,
        );
      }
    }

    // Cupom (leitura) — o desconto incide sobre `total`, já com as promoções.
    // O e-mail vai junto porque cupom pessoal e limite por cliente dependem
    // dele: sem essa informação, os dois recusam o uso.
    let couponDiscount = 0;
    let couponId: string | undefined;
    let couponCode = '';
    let couponFreeShipping = false;
    if (dto.couponCode) {
      const couponResult = await this.coupons.validate(
        dto.couponCode,
        total,
        dto.customerEmail,
      );
      couponDiscount = couponResult.discountAmount;
      couponFreeShipping = couponResult.freeShipping;
      couponId = couponResult.coupon.id;
      couponCode = couponResult.coupon.code;
    }

    /*
     * Fidelidade. Quando o programa está desligado (ou o comprador não
     * participa), `loyalty` é null e o cálculo abaixo é EXATAMENTE o de sempre
     * — é o que permite ligar o módulo numa base viva sem mexer no preço de
     * ninguém. Com o programa ligado, quem decide a combinação de nível, cupom
     * e cashback é a política, não este método.
     */
    const loyalty = await this.orderLoyalty.forCheckout({
      email: dto.customerEmail,
      customerId,
      name: dto.customerName,
      phone: dto.customerPhone,
      requestedCashback: dto.useCashback ?? 0,
      merchandiseTotal: total,
      deliveryFee,
      giftCardFee,
      couponDiscount,
      couponFreeShipping,
    });

    let effectiveDeliveryFee = couponFreeShipping ? 0 : deliveryFee;
    let tierDiscount = 0;
    let cashbackUsed = 0;
    let grandTotal = Math.max(
      0,
      total + giftCardFee + effectiveDeliveryFee - couponDiscount,
    );

    if (loyalty) {
      const { breakdown } = loyalty;
      effectiveDeliveryFee = breakdown.deliveryFee;
      tierDiscount = breakdown.tierDiscount;
      cashbackUsed = breakdown.cashbackUsed;
      grandTotal = breakdown.grandTotal;
      // A política pode ter descartado o cupom (modo "vale o maior"). Nesse
      // caso ele não pode consumir uma utilização — o cliente não recebeu
      // desconto nenhum por ele.
      if (breakdown.couponDiscount === 0) couponId = undefined;
      couponDiscount = breakdown.couponDiscount;
    }

    const merchandiseDiscount = couponDiscount + tierDiscount;
    const accessToken = randomUUID();

    const saleEntries: SaleEntry[] = [];

    /*
     * Núcleo atômico do checkout: débito de estoque, gravação do pedido e
     * consumo do cupom. Com replica set isso é UMA transação — ou tudo é
     * gravado, ou nada. Sem replica set, o TransactionRunner roda o mesmo
     * bloco sem sessão e a compensação manual (`rollbackStock`) assume.
     */
    await this.workflow.step(attempt, 'validate');
    step = 'reserve';

    let order: OrderDocument;
    try {
      order = await this.tx.run(async (session) => {
        const debited: { id: string; quantity: number }[] = [];
        saleEntries.length = 0;

        try {
          for (const { requested, product } of resolved) {
            /*
             * O débito passa pelo adaptador do cutover (D-012): com a loja em
             * `product`, é o compare-and-swap no campo legado, como sempre
             * foi; em `balance`, o campo só é espelhado e quem recusa a venda
             * é a reserva criada adiante, nesta mesma transação.
             */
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
              idempotencyKey: dto.idempotencyKey ?? null,
              snapshotVersion: 'order-snapshot/v1',
              promiseSnapshotVersion: null,
              items,
              subtotal,
              discount: subtotal - total + merchandiseDiscount,
              giftCardFee,
              deliveryFee: effectiveDeliveryFee,
              total: grandTotal,
              loyaltyAccountId: loyalty
                ? new Types.ObjectId(loyalty.context.account.id as string)
                : null,
              tierDiscount,
              cashbackUsed,
              customerName: dto.customerName,
              customerPhone: dto.customerPhone,
              customerEmail: dto.customerEmail ?? null,
              deliveryMethod,
              address,
              pickupPoint,
              giftCard,
              extraFields: dto.extraFields ?? [],
              deliveryDate: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
              deliveryTimeWindow: dto.deliveryTimeWindow ?? null,
              // Sem escolha explícita, o pedido nasce "pergunte antes".
              substitutionMode: dto.substitutionMode ?? 'ask_me',
              paymentMethod: 'pix',
              paymentStatus: 'pending',
              paymentInitializationStatus: 'pending',
              status: 'pendente',
              accessToken,
              publicAccessExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
              // O pedido precisa existir ANTES da chamada externa. Um webhook
              // muito rápido já consegue encontrá-lo por accessToken.
              pixCode: '',
              gatewayPaymentId: null,
              customerId: customerId ? new Types.ObjectId(customerId) : null,
            },
            session,
          );

          // Dentro da transação: o uso do cupom não pode "vazar" se o pedido
          // não for gravado (era `void`, e um erro aqui passava despercebido).
          if (couponId) {
            const claimed = await this.coupons.claimUsage(couponId, session, {
              code: couponCode,
              email: dto.customerEmail,
              orderId: created.id as string,
              discount: couponDiscount,
              orderTotal: grandTotal,
            });
            if (!claimed) {
              throw new ConflictException(
                'O cupom se esgotou enquanto o pedido era finalizado.',
              );
            }
          }

          /*
           * Débito do cashback na MESMA transação do pedido. Fora dela, uma
           * falha depois daqui deixaria o cliente sem o saldo e sem a compra —
           * o pior dos dois mundos, e o tipo de erro que só aparece no
           * atendimento, semanas depois.
           */
          if (loyalty && cashbackUsed > 0) {
            await this.orderLoyalty.redeem(
              {
                accountId: loyalty.context.account.id as string,
                orderId: created.id as string,
                amount: cashbackUsed,
              },
              session,
            );
          }

          /*
           * Intenção de pagamento na MESMA transação do pedido: o fato
           * financeiro nasce junto com a venda, e não depois da chamada ao
           * gateway. `Order.paymentStatus` continua sendo a projeção legada.
           */
          await this.ledger.openIntent(
            { orderId: created.id as string, amount: grandTotal },
            session,
          );

          if (dto.deliveryPromiseId) {
            const snapshot = await this.deliveryPromises.accept(
              dto.deliveryPromiseId,
              {
                orderId: created.id as string,
                method: deliveryMethod,
                date: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
                window: dto.deliveryTimeWindow ?? null,
              },
              session,
            );
            await this.repo.attachPromiseSnapshot(
              created.id as string,
              { ...snapshot },
              session,
            );
          }

          /*
           * Vaga de entrega: quando a loja limita a data/janela, o pedido só
           * existe se couber. Diferente do saldo projetado, aqui a recusa é
           * dura — prometer entrega que a operação não consegue cumprir é
           * pior do que perder a venda.
           */
          if (deliveryMethod === 'entrega' && dto.deliveryDate && dto.deliveryTimeWindow) {
            await this.deliveryCapacity.reserveForOrder(
              {
                orderId: created.id as string,
                date: dto.deliveryDate,
                window: dto.deliveryTimeWindow,
                zipCode: address?.zipCode ?? null,
              },
              session,
            );
          }

          /*
           * Reserva o saldo projetado do pedido. O `Product.stock` já foi
           * debitado acima; a reserva cobre a janela até a saída entrar no
           * ledger (outbox), para que o disponível não venda a mesma flor
           * duas vezes nesse intervalo.
           */
          for (const [index, entry] of saleEntries.entries()) {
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
            // Com a projeção mandando, a reserva É a guarda: recusá-la aqui
            // aborta a transação inteira, e o espelho volta atrás com ela.
            await this.inventorySource.assertReservation(
              reserved,
              entry.productName,
            );
          }

          await this.outbox.enqueue(
            {
              type: 'order.created',
              aggregateId: created.id,
              deduplicationKey: `order.created:${created.id}`,
              payload: {
                saleEntries: saleEntries.map((entry) => ({ ...entry })),
              },
            },
            session,
          );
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

          /*
           * A execução nasce com o pedido (D-006): entregar é um trabalho com
           * vida própria, e ele precisa existir antes de alguém agendar.
           */
          await this.fulfillments.createForOrder(
            {
              orderId: created.id as string,
              method: deliveryMethod,
              lines: items.map((item) => ({
                productId: item.productId,
                name: item.name,
                quantity: item.quantity,
              })),
              promise: {
                date: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
                window: dto.deliveryTimeWindow ?? null,
                zoneName: promise?.zoneName ?? null,
                fee: effectiveDeliveryFee,
              },
            },
            session,
          );

          /*
           * Fila de montagem (D-014): cada item composto vira um trabalho de
           * bancada, com a receita congelada do próprio pedido.
           */
          if (settings.assemblyQueueEnabled === true) {
            for (const [index, item] of items.entries()) {
              if (!item.compositionSnapshot) continue;
              await this.production.planForOrderItem(
                {
                  orderId: created.id as string,
                  orderItemIndex: index,
                  variantId: item.variantId ?? null,
                  productName: item.name,
                  quantity: item.quantity,
                  dueDate: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
                  composition: {
                    versionId: item.compositionSnapshot.versionId,
                    version: item.compositionSnapshot.version,
                    lines: item.compositionSnapshot.lines,
                  },
                },
                session,
              );
            }
          }

          await this.workflow.step(attempt, 'reserve');
          return created;
        } catch (err) {
          // Com sessão, o abort da transação já desfaz os débitos.
          if (!session) await this.rollbackStock(debited);
          throw err;
        }
      });
    } catch (err) {
      /*
       * Duas instâncias podem não enxergar a chave no primeiro read e disputar
       * o índice único. A perdedora devolve o agregado vencedor, em vez de
       * transformar um retry seguro em erro/segundo pedido.
       */
      const raced = dto.idempotencyKey
        ? await this.repo.findByIdempotencyKey(dto.idempotencyKey)
        : null;
      if (raced) return this.paymentInitialization.initialize(raced, true);
      throw err;
    }

    await this.workflow.step(attempt, 'persist');
    step = 'payment';

    const initialized = await this.paymentInitialization.initialize(order, true, {
      settings,
      mercadoPagoAccessToken,
    });
    await this.workflow.step(attempt, 'payment');
    await this.workflow.complete(attempt, order.id as string);
    return initialized;
    } catch (err) {
      await this.workflow.fail(attempt, step, err);
      throw err;
    }
  }

  /**
   * Taxa de entrega do pedido: a cotada quando há promessa, a da zona quando
   * não há. Retirada nunca paga entrega.
   */
  private async resolveDeliveryFee(
    deliveryMethod: 'entrega' | 'retirada',
    address: OrderDocument['address'],
    promise: { fee: number } | null,
  ): Promise<number> {
    if (deliveryMethod !== 'entrega' || !address) return 0;
    if (promise) return promise.fee;
    const quote = await this.deliveryZones.quote(address.zipCode);
    return quote.fee;
  }

  /**
   * Resolve entrega vs. retirada. Na retirada, busca o ponto, garante que está
   * ativo e congela um snapshot do endereço no pedido.
   */
  private async resolveFulfillment(
    method: 'entrega' | 'retirada',
    dto: CreateOrderDto,
  ): Promise<{
    address: OrderDocument['address'];
    pickupPoint: PickupSnapshot | null;
  }> {
    if (method === 'retirada') {
      if (!dto.pickupPointId) {
        throw new BadRequestException('Selecione o ponto de retirada.');
      }
      const point = await this.pickupPoints.findById(dto.pickupPointId);
      if (!point.isActive) {
        throw new ConflictException('Ponto de retirada indisponível.');
      }
      const address = `${point.street}, ${point.number}${
        point.complement ? ` - ${point.complement}` : ''
      } — ${point.neighborhood}, ${point.city}/${point.state}`;
      return {
        address: null,
        pickupPoint: { pointId: point.id, name: point.name, address },
      };
    }

    if (!dto.address) {
      throw new BadRequestException('Informe o endereço de entrega.');
    }
    return {
      address: {
        ...dto.address,
        complement: dto.address.complement ?? '',
        deliveryNotes: dto.address.deliveryNotes ?? '',
      },
      pickupPoint: null,
    };
  }

  private async rollbackStock(
    debited: { id: string; quantity: number }[],
  ): Promise<void> {
    await Promise.all(
      debited.map((d) => this.products.decrementStock(d.id, -d.quantity)),
    );
  }
}
