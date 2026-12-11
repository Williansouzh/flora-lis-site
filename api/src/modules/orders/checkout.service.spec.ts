import { BadRequestException, ConflictException } from '@nestjs/common';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { CouponsService } from '../coupons/coupons.service';
import type { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { PickupPointsService } from '../pickup-points/pickup-points.service';
import type { ProductsRepository } from '../products/products.repository';
import type { SettingsService } from '../settings/settings.service';
import { CheckoutService } from './checkout.service';
import type { CreateOrderDto } from './dto/create-order.dto';
import type { OrdersRepository } from './orders.repository';
import type { PaymentInitializationService } from './payment-initialization.service';
import type { OrderLoyaltyService } from './order-loyalty.service';
import type { OrderSnapshotService } from './order-snapshot.service';
import type { PaymentLedgerService } from '../payments/payment-ledger.service';
import type { StockReservationService } from '../stock/stock-reservation.service';
import type { InventorySourceService } from '../stock/inventory-source.service';
import type { DeliveryCapacityService } from '../delivery-capacity/delivery-capacity.service';
import type { DeliveryPromiseService } from '../delivery-capacity/delivery-promise.service';
import type { CheckoutWorkflowService } from './checkout-workflow.service';
import type { CheckoutStrictValidator } from './checkout-strict.validator';
import type { FulfillmentService } from '../fulfillment/fulfillment.service';
import type { ProductionService } from '../production/production.service';
import type { OrderDocument } from './schemas/order.schema';

const PRODUCT_ID = '507f1f77bcf86cd799439011';
const CUSTOMER_ID = '507f1f77bcf86cd799439012';
const ADDRESS = {
  recipientName: 'Ana', street: 'Rua A', number: '10', neighborhood: 'Centro',
  city: 'Fortaleza', state: 'CE', zipCode: '60000-000',
};
const DTO: CreateOrderDto = {
  idempotencyKey: '8f2c9dd4-7938-4c8d-85e3-cfb44a8177bc',
  customerName: 'Ana Silva',
  customerPhone: '(85) 99999-9999',
  customerEmail: 'ana@example.com',
  deliveryMethod: 'entrega',
  address: ADDRESS,
  items: [{ productId: PRODUCT_ID, quantity: 2 }],
};
const PRODUCT = {
  id: PRODUCT_ID, name: 'Rosas', price: 10000, discountPrice: 8000,
  cost: 3000, stock: 5, isActive: true, variants: [],
};
const CREATED = {
  id: '507f1f77bcf86cd799439099', accessToken: 'access',
  paymentInitializationStatus: 'pending', pixCode: '', gatewayPaymentId: null,
} as unknown as OrderDocument;

function build(session: object | undefined = undefined) {
  const repo = {
    findByIdempotencyKey: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue(CREATED),
    attachPromiseSnapshot: jest.fn().mockResolvedValue(CREATED),
  } as unknown as OrdersRepository;
  const products = {
    findById: jest.fn().mockResolvedValue(PRODUCT),
    decrementStock: jest.fn().mockResolvedValue({ ...PRODUCT, stock: 3 }),
  } as unknown as ProductsRepository;
  const coupons = {
    validate: jest.fn().mockResolvedValue({
      discountAmount: 1000, coupon: { id: 'coupon-1', code: 'FLORA10' },
      freeShipping: false,
    }),
    claimUsage: jest.fn().mockResolvedValue(true),
  } as unknown as CouponsService;
  const pickupPoints = {
    findById: jest.fn().mockResolvedValue({
      id: 'pickup-1', name: 'Loja Centro', isActive: true,
      street: 'Rua B', number: '20', complement: 'Sala 2',
      neighborhood: 'Centro', city: 'Fortaleza', state: 'CE',
    }),
  } as unknown as PickupPointsService;
  const settingsService = {
    getCheckoutSettings: jest.fn().mockResolvedValue({
      settings: { giftCardPrice: 500 }, mercadoPagoAccessToken: 'mp-token',
    }),
  } as unknown as SettingsService;
  const deliveryZones = {
    quote: jest.fn().mockResolvedValue({ fee: 1500, zoneName: 'Centro' }),
  } as unknown as DeliveryZonesService;
  const tx = {
    run: jest.fn().mockImplementation((fn: (value?: object) => unknown) => fn(session)),
  } as unknown as TransactionRunner;
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) } as unknown as OutboxRepository;
  const paymentInitialization = {
    initialize: jest.fn().mockImplementation((order: OrderDocument) => Promise.resolve(order)),
  } as unknown as PaymentInitializationService;
  // Programa desligado: o checkout precisa continuar calculando exatamente
  // como antes quando a loja não usa fidelidade.
  const orderLoyalty = {
    forCheckout: jest.fn().mockResolvedValue(null),
    redeem: jest.fn().mockResolvedValue(null),
  } as unknown as OrderLoyaltyService;
  const snapshots = {
    composition: jest.fn().mockResolvedValue(null),
    pricing: jest.fn((listUnitPrice: number, unitPrice: number) => ({
      pricingVersion: 'order-item-price/v1', listUnitPrice, unitPrice,
    })),
    placedPayload: jest.fn().mockReturnValue({
      eventVersion: 1, snapshotVersion: 'order-snapshot/v1', items: [],
    }),
  } as unknown as OrderSnapshotService;
  const ledger = {
    openIntent: jest.fn().mockResolvedValue({ _id: 'intent-1' }),
  } as unknown as PaymentLedgerService;
  const reservations = {
    reserveForOrder: jest.fn().mockResolvedValue({ id: 'reservation-1' }),
  } as unknown as StockReservationService;
  const deliveryCapacity = {
    reserveForOrder: jest.fn().mockResolvedValue(null),
  } as unknown as DeliveryCapacityService;
  const workflow = {
    start: jest.fn().mockResolvedValue({ _id: 'attempt-1' }),
    step: jest.fn().mockResolvedValue(undefined),
    complete: jest.fn().mockResolvedValue(undefined),
    fail: jest.fn().mockResolvedValue(undefined),
  } as unknown as CheckoutWorkflowService;
  const strict = {
    assert: jest.fn().mockResolvedValue(undefined),
  } as unknown as CheckoutStrictValidator;
  const fulfillments = {
    createForOrder: jest.fn().mockResolvedValue({ _id: 'fulfillment-1' }),
  } as unknown as FulfillmentService;
  const production = {
    planForOrderItem: jest.fn().mockResolvedValue({ _id: 'job-1' }),
  } as unknown as ProductionService;
  const deliveryPromises = {
    load: jest.fn().mockResolvedValue({ fee: 900 }),
    accept: jest.fn().mockResolvedValue({
      promiseVersion: 'delivery-promise/v1',
      promiseId: 'promise-1',
      fee: 900,
    }),
  } as unknown as DeliveryPromiseService;
  const inventorySource = {
    // Loja em `product`: o comportamento legado, que é o padrão de todas.
    debitForSale: jest.fn().mockImplementation((
      input: { productId: string; quantity: number },
      session?: never,
    ) =>
      products.decrementStock(input.productId, input.quantity, session).then(
        (updated: { stock: number } | null) =>
          updated ? { resultingStock: updated.stock, guardedBy: 'product' } : null,
      ),
    ),
    assertReservation: jest.fn().mockResolvedValue(undefined),
    guardsWithBalance: jest.fn().mockResolvedValue(false),
  } as unknown as InventorySourceService;
  const service = new CheckoutService(
    repo, products, coupons, pickupPoints, settingsService, deliveryZones,
    tx, outbox, paymentInitialization, orderLoyalty, snapshots, ledger,
    reservations, inventorySource, deliveryCapacity, deliveryPromises, workflow,
    strict, fulfillments, production,
  );
  return {
    service, repo, products, coupons, pickupPoints, settingsService,
    deliveryZones, tx, outbox, paymentInitialization, orderLoyalty, snapshots,
    ledger, reservations, inventorySource, deliveryCapacity, deliveryPromises,
    workflow, strict, fulfillments, production,
  };
}

describe('CheckoutService', () => {
  it('recusa carrinho vazio antes de acessar dependências', async () => {
    const { service, products } = build();
    await expect(service.create({ ...DTO, items: [] }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(products.findById).not.toHaveBeenCalled();
  });

  it('retry idempotente retorna o pedido existente sem novo débito', async () => {
    const { service, repo, products, paymentInitialization } = build();
    (repo.findByIdempotencyKey as jest.Mock).mockResolvedValue(CREATED);

    await expect(service.create(DTO)).resolves.toBe(CREATED);

    expect(products.decrementStock).not.toHaveBeenCalled();
    expect(paymentInitialization.initialize).toHaveBeenCalledWith(CREATED, true);
  });

  it('exige endereço na entrega e ponto ativo na retirada', async () => {
    const missingAddress = build();
    await expect(missingAddress.service.create({ ...DTO, address: undefined }))
      .rejects.toBeInstanceOf(BadRequestException);

    const missingPoint = build();
    await expect(missingPoint.service.create({
      ...DTO, deliveryMethod: 'retirada', address: undefined, pickupPointId: undefined,
    })).rejects.toBeInstanceOf(BadRequestException);

    const inactive = build();
    (inactive.pickupPoints.findById as jest.Mock).mockResolvedValue({ isActive: false });
    await expect(inactive.service.create({
      ...DTO, deliveryMethod: 'retirada', address: undefined, pickupPointId: 'pickup-1',
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('retirada congela snapshot e não cobra frete', async () => {
    const { service, repo, deliveryZones } = build();
    await service.create({
      ...DTO, deliveryMethod: 'retirada', address: undefined, pickupPointId: 'pickup-1',
    });

    expect(deliveryZones.quote).not.toHaveBeenCalled();
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      deliveryMethod: 'retirada', address: null, deliveryFee: 0,
      pickupPoint: expect.objectContaining({
        pointId: 'pickup-1', address: 'Rua B, 20 - Sala 2 — Centro, Fortaleza/CE',
      }),
    }), undefined);
  });

  it('recusa produto inativo, falta de estoque e variação inválida', async () => {
    const unavailable = build();
    (unavailable.products.findById as jest.Mock).mockResolvedValue({ ...PRODUCT, isActive: false });
    await expect(unavailable.service.create(DTO)).rejects.toBeInstanceOf(ConflictException);

    const noStock = build();
    (noStock.products.findById as jest.Mock).mockResolvedValue({ ...PRODUCT, stock: 1 });
    await expect(noStock.service.create(DTO)).rejects.toBeInstanceOf(ConflictException);

    const needsVariant = build();
    (needsVariant.products.findById as jest.Mock).mockResolvedValue({
      ...PRODUCT, variants: [{ label: 'M', price: 12000 }],
    });
    await expect(needsVariant.service.create(DTO)).rejects.toBeInstanceOf(BadRequestException);

    const invalidVariant = build();
    (invalidVariant.products.findById as jest.Mock).mockResolvedValue({
      ...PRODUCT, variants: [{ label: 'M', price: 12000 }],
    });
    await expect(invalidVariant.service.create({
      ...DTO, items: [{ ...DTO.items[0], variantLabel: 'X' }],
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('grava os benefícios de fidelidade e debita o saldo na mesma transação', async () => {
    const { service, repo, orderLoyalty, coupons } = build();
    (orderLoyalty.forCheckout as jest.Mock).mockResolvedValue({
      context: { account: { id: '507f1f77bcf86cd799439077' } },
      breakdown: {
        tierDiscount: 1600,
        couponDiscount: 0,
        merchandiseDiscount: 1600,
        deliveryFee: 0,
        cashbackUsed: 2000,
        grandTotal: 12_400,
        notes: ['tier_beats_coupon'],
      },
    });

    await service.create({ ...DTO, couponCode: 'FLORA10' }, CUSTOMER_ID);

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        // 20.000 de lista − 4.000 de promoção − 1.600 do nível.
        discount: 5600,
        tierDiscount: 1600,
        cashbackUsed: 2000,
        deliveryFee: 0,
        total: 12_400,
      }),
      undefined,
    );
    expect(orderLoyalty.redeem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 2000, orderId: CREATED.id }),
      undefined,
    );
    // O cupom perdeu para o nível: não pode consumir uma utilização.
    expect(coupons.claimUsage).not.toHaveBeenCalled();
  });

  it('sem saldo usado, nada é debitado da carteira', async () => {
    const { service, orderLoyalty } = build();
    (orderLoyalty.forCheckout as jest.Mock).mockResolvedValue({
      context: { account: { id: '507f1f77bcf86cd799439077' } },
      breakdown: {
        tierDiscount: 0,
        couponDiscount: 0,
        merchandiseDiscount: 0,
        deliveryFee: 1500,
        cashbackUsed: 0,
        grandTotal: 17_500,
        notes: [],
      },
    });

    await service.create(DTO, CUSTOMER_ID);

    expect(orderLoyalty.redeem).not.toHaveBeenCalled();
  });

  it('recalcula preço, promoção, frete, cartão e cupom no servidor', async () => {
    const { service, repo, coupons, outbox, paymentInitialization } = build();
    await service.create({
      ...DTO,
      couponCode: 'FLORA10',
      giftCard: { message: 'Feliz aniversário!', from: 'João', to: 'Ana' },
      deliveryDate: '2026-08-10',
    }, CUSTOMER_ID);

    // O e-mail vai junto: cupom pessoal e limite por cliente dependem dele.
    expect(coupons.validate).toHaveBeenCalledWith(
      'FLORA10',
      16000,
      'ana@example.com',
    );
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      subtotal: 20000,
      discount: 5000,
      giftCardFee: 500,
      deliveryFee: 1500,
      total: 17000,
      customerId: expect.objectContaining({}),
      items: [expect.objectContaining({ unitPrice: 8000, unitCost: 3000, quantity: 2 })],
    }), undefined);
    expect(coupons.claimUsage).toHaveBeenCalledWith(
      'coupon-1',
      undefined,
      expect.objectContaining({ code: 'FLORA10', email: 'ana@example.com' }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(expect.objectContaining({
      type: 'order.created', payload: { saleEntries: [expect.objectContaining({ resultingStock: 3 })] },
    }), undefined);
    expect(outbox.enqueue).toHaveBeenCalledWith(expect.objectContaining({
      type: 'order.placed',
      deduplicationKey: `order.placed:${CREATED.id}:v1`,
    }), undefined);
    expect(paymentInitialization.initialize).toHaveBeenCalledWith(
      CREATED, true,
      expect.objectContaining({ mercadoPagoAccessToken: 'mp-token' }),
    );
  });

  it('variação escolhida substitui preço promocional e preserva label', async () => {
    const { service, products, repo } = build();
    (products.findById as jest.Mock).mockResolvedValue({
      ...PRODUCT, variants: [{
        id: 'var_111111111111111111111111', sku: 'ROS-M', label: 'M',
        price: 12000, isActive: true, productionPolicy: 'finished_good',
      }],
    });

    await service.create({
      ...DTO, items: [{ ...DTO.items[0], variantLabel: 'M' }],
    });

    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      subtotal: 24000, total: 25500,
      snapshotVersion: 'order-snapshot/v1',
      promiseSnapshotVersion: null,
      items: [expect.objectContaining({
        variantLabel: 'M', variantId: 'var_111111111111111111111111',
        sku: 'ROS-M', unitPrice: 12000,
        pricingSnapshot: {
          pricingVersion: 'order-item-price/v1',
          listUnitPrice: 12000,
          unitPrice: 12000,
        },
      })],
    }), undefined);
  });

  it('falha no segundo débito compensa o primeiro fora de transação', async () => {
    const { service, products, repo } = build();
    const secondId = '507f1f77bcf86cd799439022';
    (products.findById as jest.Mock)
      .mockResolvedValueOnce(PRODUCT)
      .mockResolvedValueOnce({ ...PRODUCT, id: secondId, name: 'Lírios' });
    (products.decrementStock as jest.Mock)
      .mockResolvedValueOnce({ ...PRODUCT, stock: 4 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...PRODUCT, stock: 5 });

    await expect(service.create({
      ...DTO,
      items: [{ productId: PRODUCT_ID, quantity: 1 }, { productId: secondId, quantity: 1 }],
    })).rejects.toBeInstanceOf(ConflictException);

    expect(products.decrementStock).toHaveBeenLastCalledWith(PRODUCT_ID, -1);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('falha com sessão delega rollback ao Mongo', async () => {
    const session = { id: 'session' };
    const { service, products } = build(session);
    (products.decrementStock as jest.Mock).mockResolvedValue(null);

    await expect(service.create(DTO)).rejects.toBeInstanceOf(ConflictException);

    expect(products.decrementStock).toHaveBeenCalledTimes(1);
    expect(products.decrementStock).toHaveBeenCalledWith(PRODUCT_ID, 2, session);
  });

  it('corrida na chave idempotente devolve o vencedor após rollback', async () => {
    const { service, repo, products, paymentInitialization } = build();
    (products.decrementStock as jest.Mock).mockRejectedValue(new Error('duplicate key'));
    (repo.findByIdempotencyKey as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(CREATED);

    await expect(service.create(DTO)).resolves.toBe(CREATED);
    expect(paymentInitialization.initialize).toHaveBeenCalledWith(CREATED, true);
  });

  it('cupom esgotado aborta pedido e compensa estoque sem sessão', async () => {
    const { service, products, coupons, outbox } = build();
    (coupons.claimUsage as jest.Mock).mockResolvedValue(false);

    await expect(service.create({ ...DTO, couponCode: 'ULTIMO' }))
      .rejects.toBeInstanceOf(ConflictException);

    expect(products.decrementStock).toHaveBeenLastCalledWith(PRODUCT_ID, -2);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('abre a intenção de pagamento na mesma transação do pedido', async () => {
    const session = { id: 'session-1' };
    const { service, ledger, repo } = build(session);

    await service.create(DTO);

    const [persisted] = (repo.create as jest.Mock).mock.calls[0] as [
      { total: number },
    ];
    expect(ledger.openIntent).toHaveBeenCalledWith(
      { orderId: CREATED.id, amount: persisted.total },
      session,
    );
  });

  it('segura o saldo projetado de cada item na transação do pedido', async () => {
    const session = { id: 'session-1' };
    const { service, reservations } = build(session);

    await service.create(DTO);

    expect(reservations.reserveForOrder).toHaveBeenCalledWith(
      {
        orderId: CREATED.id,
        index: 0,
        productId: PRODUCT_ID,
        productName: 'Rosas',
        quantity: 2,
        resultingStock: 3,
      },
      session,
    );
  });

  it('a taxa cotada na promessa é a taxa cobrada, e fica congelada no pedido', async () => {
    const session = { id: 'session-1' };
    const { service, repo, deliveryZones, deliveryPromises } = build(session);

    await service.create({ ...DTO, deliveryPromiseId: '507f1f77bcf86cd799439011' });

    // Com promessa, a zona não é consultada de novo: vale o que foi cotado.
    expect(deliveryZones.quote).not.toHaveBeenCalled();
    const [persisted] = (repo.create as jest.Mock).mock.calls[0] as [
      { deliveryFee: number },
    ];
    expect(persisted.deliveryFee).toBe(900);
    expect(deliveryPromises.accept).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      expect.objectContaining({ orderId: CREATED.id, method: 'entrega' }),
      session,
    );
    expect(repo.attachPromiseSnapshot).toHaveBeenCalledWith(
      CREATED.id,
      expect.objectContaining({ promiseId: 'promise-1', fee: 900 }),
      session,
    );
  });

  it('data e janela escolhidas consomem uma vaga de entrega', async () => {
    const session = { id: 'session-1' };
    const { service, deliveryCapacity } = build(session);

    await service.create({
      ...DTO,
      deliveryDate: '2026-09-10',
      deliveryTimeWindow: 'tarde',
    });

    expect(deliveryCapacity.reserveForOrder).toHaveBeenCalledWith(
      {
        orderId: CREATED.id,
        date: '2026-09-10',
        window: 'tarde',
        zipCode: ADDRESS.zipCode,
      },
      session,
    );
  });

  it('retirada na loja não consome vaga de entrega', async () => {
    const { service, deliveryCapacity } = build();

    await service.create({
      ...DTO,
      deliveryMethod: 'retirada',
      address: undefined,
      pickupPointId: 'pickup-1',
      deliveryDate: '2026-09-10',
      deliveryTimeWindow: 'tarde',
    });

    expect(deliveryCapacity.reserveForOrder).not.toHaveBeenCalled();
  });

  it('sem promessa, a taxa continua vindo da zona de entrega', async () => {
    const { service, repo, deliveryZones, deliveryPromises } = build();

    await service.create(DTO);

    expect(deliveryZones.quote).toHaveBeenCalledWith(ADDRESS.zipCode);
    expect(deliveryPromises.load).not.toHaveBeenCalled();
    expect(repo.attachPromiseSnapshot).not.toHaveBeenCalled();
  });

  it('registra os passos do workflow e conclui a tentativa', async () => {
    const { service, workflow } = build();

    await service.create(DTO);

    expect(workflow.start).toHaveBeenCalledWith(
      expect.objectContaining({ itemCount: 1 }),
    );
    expect(
      (workflow.step as jest.Mock).mock.calls.map(([, step]) => step),
    ).toEqual(['quote', 'validate', 'reserve', 'persist', 'payment']);
    expect(workflow.complete).toHaveBeenCalledWith(
      { _id: 'attempt-1' },
      CREATED.id,
    );
    expect(workflow.fail).not.toHaveBeenCalled();
  });

  it('falha de reserva marca o passo em que o checkout morreu', async () => {
    const { service, products, workflow } = build();
    (products.decrementStock as jest.Mock).mockResolvedValue(null);

    await expect(service.create(DTO)).rejects.toBeInstanceOf(ConflictException);

    expect(workflow.fail).toHaveBeenCalledWith(
      { _id: 'attempt-1' },
      'reserve',
      expect.any(Error),
    );
    expect(workflow.complete).not.toHaveBeenCalled();
  });

  it('recusa da validação estrita não chega a mexer no estoque', async () => {
    const { service, products, strict, workflow } = build();
    (strict.assert as jest.Mock).mockRejectedValue(
      new BadRequestException('Informe a cotação de entrega.'),
    );

    await expect(service.create(DTO)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(products.decrementStock).not.toHaveBeenCalled();
    expect(workflow.fail).toHaveBeenCalledWith(
      { _id: 'attempt-1' },
      'validate',
      expect.any(Error),
    );
  });

  it('a execução nasce com o pedido, com as linhas e a promessa', async () => {
    const session = { id: 'session-1' };
    const { service, fulfillments } = build(session);

    await service.create({ ...DTO, deliveryDate: '2030-05-12' });

    expect(fulfillments.createForOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: CREATED.id,
        method: 'entrega',
        lines: [
          expect.objectContaining({ productId: PRODUCT_ID, quantity: 2 }),
        ],
        promise: expect.objectContaining({ date: '2030-05-12' }),
      }),
      session,
    );
  });

  it('copia para o pedido o modelo de cartão escolhido, lido da loja', async () => {
    const { service, repo, settingsService } = build();
    (settingsService.getCheckoutSettings as jest.Mock).mockResolvedValue({
      settings: {
        giftCardPrice: 500,
        giftCardTemplates: [{
          id: 'peonias', name: 'Peônias', frontImage: '/cartoes/redoute-peonias.jpg',
          backImage: '', finish: 'handwritten', textBox: { x: 10, y: 12, w: 80, h: 70 },
          inkColor: '#26304f', widthMm: 100, heightMm: 140, active: true,
        }],
      },
      mercadoPagoAccessToken: 'mp-token',
    });

    await service.create({
      ...DTO,
      giftCard: { message: 'Com carinho', to: 'Ana', templateId: 'peonias' },
    }, CUSTOMER_ID);

    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      giftCardFee: 500,
      giftCard: expect.objectContaining({
        message: 'Com carinho',
        template: expect.objectContaining({ id: 'peonias', finish: 'handwritten' }),
      }),
    }), undefined);
  });

  it('recusa o pedido quando o modelo de cartão foi desligado', async () => {
    const { service, repo, settingsService } = build();
    (settingsService.getCheckoutSettings as jest.Mock).mockResolvedValue({
      settings: { giftCardPrice: 500, giftCardTemplates: [] },
      mercadoPagoAccessToken: 'mp-token',
    });

    await expect(service.create({
      ...DTO,
      giftCard: { message: 'Com carinho', templateId: 'peonias' },
    }, CUSTOMER_ID)).rejects.toThrow('modelo de cartão');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('a fila de montagem só recebe job quando a loja liga o painel', async () => {
    const { service, production, settingsService } = build();
    (settingsService.getCheckoutSettings as jest.Mock).mockResolvedValue({
      settings: { giftCardPrice: 500, assemblyQueueEnabled: true },
      mercadoPagoAccessToken: 'mp-token',
    });

    await service.create(DTO);

    // O produto do teste é simples: sem composição, não há bancada envolvida.
    expect(production.planForOrderItem).not.toHaveBeenCalled();
  });

  it('item composto vira job com a receita congelada do pedido', async () => {
    const { service, production, settingsService, snapshots } = build();
    (settingsService.getCheckoutSettings as jest.Mock).mockResolvedValue({
      settings: { giftCardPrice: 500, assemblyQueueEnabled: true },
      mercadoPagoAccessToken: 'mp-token',
    });
    (snapshots.composition as jest.Mock).mockResolvedValue({
      templateId: 'template-1',
      versionId: 'version-1',
      version: 3,
      lines: [
        {
          inventoryItemId: '507f1f77bcf86cd799439011',
          quantity: 12,
          unit: 'stem',
          expectedWastePercent: 10,
          required: true,
          flexibleGroup: null,
        },
      ],
    });

    await service.create({ ...DTO, deliveryDate: '2030-05-12' });

    expect(production.planForOrderItem).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: CREATED.id,
        orderItemIndex: 0,
        quantity: 2,
        dueDate: '2030-05-12',
        composition: expect.objectContaining({ versionId: 'version-1', version: 3 }),
      }),
      undefined,
    );
  });
});
