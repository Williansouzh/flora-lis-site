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
import { CouponsService } from '../coupons/coupons.service';
import { PickupPointsService } from '../pickup-points/pickup-points.service';
import { SettingsService } from '../settings/settings.service';
import { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  GiftCard,
  OrderDocument,
  OrderItem,
  PickupSnapshot,
} from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';
import { PaymentInitializationService } from './payment-initialization.service';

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

    // Cartão (opcional) — taxa vem das configurações do BD, nunca do cliente.
    const giftCard: GiftCard | null = dto.giftCard
      ? {
          message: dto.giftCard.message,
          from: dto.giftCard.from ?? '',
          to: dto.giftCard.to ?? '',
        }
      : null;
    // Frete: zona correspondente ao CEP quando cadastrada, senão taxa padrão.
    const [giftCardFee, deliveryFee] = await Promise.all([
      Promise.resolve(giftCard ? settings.giftCardPrice : 0),
      deliveryMethod === 'entrega' && address
        ? this.deliveryZones.quote(address.zipCode).then((q) => q.fee)
        : Promise.resolve(0),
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
      } else if (product.variants?.length) {
        throw new BadRequestException(
          `Selecione uma variação para "${product.name}".`,
        );
      }

      subtotal += listPrice * requested.quantity;
      total += effective * requested.quantity;
      items.push({
        productId: product.id,
        name: product.name,
        variantLabel,
        unitPrice: effective,
        unitCost: product.cost ?? 0,
        quantity: requested.quantity,
      });
    }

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
    let couponDiscount = 0;
    let couponId: string | undefined;
    if (dto.couponCode) {
      const couponResult = await this.coupons.validate(dto.couponCode, total);
      couponDiscount = couponResult.discountAmount;
      couponId = couponResult.coupon.id;
    }

    const grandTotal = Math.max(0, total + giftCardFee + deliveryFee - couponDiscount);
    const accessToken = randomUUID();

    const saleEntries: SaleEntry[] = [];

    /*
     * Núcleo atômico do checkout: débito de estoque, gravação do pedido e
     * consumo do cupom. Com replica set isso é UMA transação — ou tudo é
     * gravado, ou nada. Sem replica set, o TransactionRunner roda o mesmo
     * bloco sem sessão e a compensação manual (`rollbackStock`) assume.
     */
    let order: OrderDocument;
    try {
      order = await this.tx.run(async (session) => {
        const debited: { id: string; quantity: number }[] = [];
        saleEntries.length = 0;

        try {
          for (const { requested, product } of resolved) {
            const updated = await this.products.decrementStock(
              requested.productId,
              requested.quantity,
              session,
            );
            if (!updated) {
              throw new ConflictException(
                `Estoque insuficiente para ${product?.name ?? requested.productId}.`,
              );
            }
            debited.push({ id: requested.productId, quantity: requested.quantity });
            saleEntries.push({
              productId: requested.productId,
              productName: product?.name ?? requested.productId,
              quantity: requested.quantity,
              resultingStock: updated.stock,
            });
          }

          const created = await this.repo.create(
            {
              idempotencyKey: dto.idempotencyKey ?? null,
              items,
              subtotal,
              discount: subtotal - total + couponDiscount,
              giftCardFee,
              deliveryFee,
              total: grandTotal,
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
            const claimed = await this.coupons.claimUsage(couponId, session);
            if (!claimed) {
              throw new ConflictException(
                'O cupom se esgotou enquanto o pedido era finalizado.',
              );
            }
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

    return this.paymentInitialization.initialize(order, true, {
      settings,
      mercadoPagoAccessToken,
    });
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
