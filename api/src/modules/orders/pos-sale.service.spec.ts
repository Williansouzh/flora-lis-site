import { BadRequestException, ConflictException } from '@nestjs/common';
import { PosSaleService } from './pos-sale.service';
import type { OrdersRepository } from './orders.repository';
import type { ProductsRepository } from '../products/products.repository';
import type { StockService } from '../stock/stock.service';
import type { StockReservationService } from '../stock/stock-reservation.service';
import type { InventorySourceService } from '../stock/inventory-source.service';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { AuditService } from '../audit/audit.service';
import type { CashSessionsService } from '../cash-sessions/cash-sessions.service';
import type { FiscalService } from '../fiscal/fiscal.service';
import type { FiscalProfileService } from '../fiscal/fiscal-profile.service';
import type { FinanceService } from '../finance/finance.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { OrderSnapshotService } from './order-snapshot.service';
import type { CreatePosSaleDto } from './dto/create-pos-sale.dto';

const OPERATOR = { sub: 'u1', email: 'op@loja.com', name: 'Op', role: 'gerente' as const };

function product(over: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    name: 'Rosas',
    price: 5000,
    discountPrice: null,
    cost: 0,
    isActive: true,
    stock: 10,
    variants: [],
    ...over,
  };
}

function build(prod: Record<string, unknown> | null = product(), session: object | null = null) {
  const created: Record<string, unknown>[] = [];
  const products = {
    findById: jest.fn().mockResolvedValue(prod),
    decrementStock: jest.fn().mockResolvedValue({ stock: 8 }),
  } as unknown as ProductsRepository;
  const repo = {
    create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
      created.push(doc);
      return Promise.resolve({ id: 'ord1', ...doc });
    }),
  } as unknown as OrdersRepository;
  const stock = { recordSales: jest.fn().mockResolvedValue(undefined) } as unknown as StockService;
  const tx = {
    run: jest.fn().mockImplementation((fn: (s: object | null) => unknown) => fn(session)),
  } as unknown as TransactionRunner;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const cashSessions = {
    currentSessionIdFor: jest.fn().mockResolvedValue(null),
  } as unknown as CashSessionsService;
  const fiscal = { request: jest.fn().mockResolvedValue(false) } as unknown as FiscalService;
  const fiscalProfiles = {
    get: jest.fn().mockResolvedValue({ allowed: false, profile: null, readiness: [] }),
  } as unknown as FiscalProfileService;
  const finance = {
    ensureOrderReceivable: jest.fn().mockResolvedValue(undefined),
  } as unknown as FinanceService;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const snapshots = {
    composition: jest.fn().mockResolvedValue(null),
    pricing: jest.fn((listUnitPrice: number, unitPrice: number) => ({
      pricingVersion: 'order-item-price/v1', listUnitPrice, unitPrice,
    })),
    placedPayload: jest.fn().mockReturnValue({
      eventVersion: 1, snapshotVersion: 'order-snapshot/v1', items: [],
    }),
  } as unknown as OrderSnapshotService;
  const reservations = {
    reserveForOrder: jest.fn().mockResolvedValue({ _id: 'reservation-1' }),
  } as unknown as StockReservationService;
  const inventorySource = {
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
  const service = new PosSaleService(
    repo, products, stock, reservations, inventorySource, tx, audit,
    cashSessions, fiscal, fiscalProfiles, finance, outbox, snapshots,
  );
  return {
    service, repo, products, stock, reservations, inventorySource, tx, audit,
    cashSessions, fiscal, fiscalProfiles, finance, outbox, snapshots, created,
  };
}

const dto = (over: Partial<CreatePosSaleDto> = {}): CreatePosSaleDto => ({
  items: [{ productId: 'p1', quantity: 2 }],
  payments: [{ method: 'dinheiro', amount: 10000 }],
  ...over,
});

describe('PosSaleService', () => {
  it('recusa quando a soma dos pagamentos não bate com o total', async () => {
    const { service } = build();
    await expect(
      service.create(dto({ payments: [{ method: 'dinheiro', amount: 9000 }] }), OPERATOR),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa desconto maior que o valor dos itens', async () => {
    const { service } = build();
    await expect(
      service.create(
        dto({ discount: 20000, payments: [{ method: 'dinheiro', amount: 0 }] }),
        OPERATOR,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cria a venda: origin pdv, pago, baixa estoque e grava ledger', async () => {
    const { service, products, stock, audit, created } = build();
    const order = await service.create(dto(), OPERATOR);
    expect(products.decrementStock).toHaveBeenCalledWith('p1', 2, null);
    expect(stock.recordSales).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'pos.sale' }),
    );
    expect(created[0]).toMatchObject({
      origin: 'pdv',
      customerName: 'Consumidor',
      customerPhone: 'Não informado',
      paymentStatus: 'approved',
      status: 'entregue',
      paymentMethod: 'dinheiro',
      operatorId: 'u1',
      total: 10000,
    });
    expect(order.id).toBe('ord1');
  });

  it('preserva nome e telefone quando o operador identifica o cliente', async () => {
    const { service, created } = build();
    await service.create(
      dto({ customerName: '  Maria  ', customerPhone: '  85999990000  ' }),
      OPERATOR,
    );
    expect(created[0]).toMatchObject({
      customerName: 'Maria',
      customerPhone: '85999990000',
    });
  });

  it('aplica desconto e valida o pagamento contra o total já com desconto', async () => {
    const { service, created } = build();
    await service.create(
      dto({ discount: 1500, payments: [{ method: 'pix', amount: 8500 }] }),
      OPERATOR,
    );
    expect(created[0]).toMatchObject({ total: 8500, paymentMethod: 'pix' });
  });

  it('pagamento dividido marca paymentMethod como multiplo', async () => {
    const { service, created } = build();
    await service.create(
      dto({
        payments: [
          { method: 'dinheiro', amount: 6000 },
          { method: 'cartao_credito', amount: 4000 },
        ],
      }),
      OPERATOR,
    );
    expect(created[0]).toMatchObject({ paymentMethod: 'multiplo' });
  });

  it('recusa produto inativo/inexistente', async () => {
    const { service } = build(null);
    await expect(service.create(dto(), OPERATOR)).rejects.toBeInstanceOf(ConflictException);
  });

  it('recusa estoque insuficiente', async () => {
    const { service } = build(product({ stock: 1 }));
    await expect(service.create(dto(), OPERATOR)).rejects.toBeInstanceOf(ConflictException);
  });

  it('exige variação quando o produto possui opções e recusa label inválida', async () => {
    const variants = [
      { label: 'M', price: 6500 },
      { label: 'G', price: 7500 },
    ];
    const missing = build(product({ variants }));
    await expect(missing.service.create(dto(), OPERATOR))
      .rejects.toBeInstanceOf(BadRequestException);

    const invalid = build(product({ variants }));
    await expect(invalid.service.create(dto({
      items: [{ productId: 'p1', variantLabel: 'X', quantity: 2 }],
    }), OPERATOR)).rejects.toBeInstanceOf(ConflictException);
  });

  it('usa preço da variação, custo e sessão de caixa no snapshot', async () => {
    const { service, cashSessions, created } = build(product({
      price: 5000, discountPrice: 4000, cost: 2500,
      variants: [{
        id: 'var_111111111111111111111111', sku: 'ROS-M', label: 'M',
        price: 6500, isActive: true, productionPolicy: 'finished_good',
      }],
    }));
    (cashSessions.currentSessionIdFor as jest.Mock).mockResolvedValue('cash-1');

    await service.create(dto({
      items: [{ productId: 'p1', variantLabel: 'M', quantity: 2 }],
      payments: [{ method: 'dinheiro', amount: 13000 }],
    }), OPERATOR);

    expect(created[0]).toMatchObject({
      subtotal: 13000, total: 13000, cashSessionId: 'cash-1',
      snapshotVersion: 'order-snapshot/v1',
      promiseSnapshotVersion: null,
      items: [{
        variantLabel: 'M', variantId: 'var_111111111111111111111111',
        sku: 'ROS-M', unitPrice: 6500, unitCost: 2500, quantity: 2,
        pricingSnapshot: {
          pricingVersion: 'order-item-price/v1',
          listUnitPrice: 6500,
          unitPrice: 6500,
        },
      }],
    });
  });

  it('variação sem SKU próprio herda o do produto — e sem nenhum, fica nulo', async () => {
    const semSku = build(product({
      cost: undefined,
      variants: [{ id: 'var_1', label: 'M', price: 6500, isActive: true }],
    }));
    await semSku.service.create(dto({
      items: [{ productId: 'p1', variantLabel: 'M', quantity: 2 }],
      payments: [{ method: 'dinheiro', amount: 13000 }],
    }), OPERATOR);
    expect(semSku.created[0]).toMatchObject({
      items: [{ sku: null, unitCost: 0 }],
    });

    const doProduto = build(product({
      sku: 'ROS',
      variants: [{ id: 'var_1', label: 'M', price: 6500, isActive: true }],
    }));
    await doProduto.service.create(dto({
      items: [{ productId: 'p1', variantLabel: 'M', quantity: 2 }],
      payments: [{ method: 'dinheiro', amount: 13000 }],
    }), OPERATOR);
    expect(doProduto.created[0]).toMatchObject({ items: [{ sku: 'ROS' }] });
  });

  it('produto sem saldo cadastrado vale zero, não infinito', async () => {
    const { service, repo } = build(product({ stock: undefined }));

    await expect(service.create(dto(), OPERATOR))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('congela preço promocional e contabiliza a promoção como desconto', async () => {
    const { service, created } = build(product({ price: 5000, discountPrice: 4000 }));
    await service.create(dto({
      discount: 500,
      payments: [{ method: 'pix', amount: 7500 }],
    }), OPERATOR);

    expect(created[0]).toMatchObject({ subtotal: 10000, discount: 2500, total: 7500 });
  });

  it('compensa débitos anteriores quando a corrida perde estoque sem transação', async () => {
    const { service, products, repo, stock } = build();
    (products.findById as jest.Mock)
      .mockResolvedValueOnce(product({ id: 'p1', name: 'Rosas' }))
      .mockResolvedValueOnce(product({ id: 'p2', name: 'Lírios' }));
    (products.decrementStock as jest.Mock)
      .mockResolvedValueOnce({ stock: 9 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ stock: 10 });

    await expect(service.create(dto({
      items: [
        { productId: 'p1', quantity: 1 },
        { productId: 'p2', quantity: 1 },
      ],
    }), OPERATOR)).rejects.toBeInstanceOf(ConflictException);

    expect(products.decrementStock).toHaveBeenNthCalledWith(3, 'p1', -1);
    expect(repo.create).not.toHaveBeenCalled();
    expect(stock.recordSales).not.toHaveBeenCalled();
  });

  it('deixa o rollback para o Mongo quando existe sessão transacional', async () => {
    const session = { id: 'mongo-session' };
    const { service, products } = build(product(), session);
    (products.decrementStock as jest.Mock).mockResolvedValue(null);

    await expect(service.create(dto(), OPERATOR))
      .rejects.toBeInstanceOf(ConflictException);
    expect(products.decrementStock).toHaveBeenCalledTimes(1);
    expect(products.decrementStock).toHaveBeenCalledWith('p1', 2, session);
  });

  it('propaga falha do ledger e compensa estoque fora de transação', async () => {
    const { service, products, stock } = build();
    (stock.recordSales as jest.Mock).mockRejectedValue(new Error('ledger offline'));

    await expect(service.create(dto(), OPERATOR)).rejects.toThrow('ledger offline');
    expect(products.decrementStock).toHaveBeenNthCalledWith(2, 'p1', -2);
  });

  it('com a projeção mandando, o balcão reserva antes de gravar o ledger', async () => {
    const { service, reservations, inventorySource, stock } = build();
    (inventorySource.guardsWithBalance as jest.Mock).mockResolvedValue(true);

    await service.create(dto(), OPERATOR);

    expect(reservations.reserveForOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'ord1', index: 0, productId: 'p1', quantity: 2,
      }),
      null,
    );
    // A reserva é conferida antes de virar saída — sem hold, não há venda.
    expect(inventorySource.assertReservation).toHaveBeenCalledWith(
      { _id: 'reservation-1' },
      'Rosas',
    );
    expect(stock.recordSales).toHaveBeenCalled();
  });

  it('reserva recusada derruba a venda antes do ledger', async () => {
    const { service, inventorySource, stock } = build();
    (inventorySource.guardsWithBalance as jest.Mock).mockResolvedValue(true);
    (inventorySource.assertReservation as jest.Mock).mockRejectedValue(
      new ConflictException('Estoque insuficiente para Rosas.'),
    );

    await expect(service.create(dto(), OPERATOR)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(stock.recordSales).not.toHaveBeenCalled();
  });

  it('registra recebível e emite NFC-e por solicitação explícita', async () => {
    const { service, finance, fiscal } = build();
    await service.create(dto({ fiscal: true }), OPERATOR);

    expect(finance.ensureOrderReceivable).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ord1' }),
    );
    expect(fiscal.request).toHaveBeenCalledWith('ord1', 'nfce', undefined);
  });

  it('emite NF-e com CNPJ quando o perfil define fiscal como padrão', async () => {
    const { service, fiscalProfiles, fiscal } = build();
    (fiscalProfiles.get as jest.Mock).mockResolvedValue({
      allowed: true, profile: { pdvFiscalDefault: true }, readiness: [],
    });
    const buyerCnpj = '12345678000199';

    await service.create(dto({ buyerCnpj }), OPERATOR);
    expect(fiscal.request).toHaveBeenCalledWith('ord1', 'nfe', buyerCnpj);
  });

  it('não emite documento quando perfil ou política não permitem', async () => {
    const { service, fiscal } = build();
    await service.create(dto({ fiscal: false }), OPERATOR);
    expect(fiscal.request).not.toHaveBeenCalled();
  });
});
