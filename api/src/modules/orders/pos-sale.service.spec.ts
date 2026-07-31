import { BadRequestException, ConflictException } from '@nestjs/common';
import { PosSaleService } from './pos-sale.service';
import type { OrdersRepository } from './orders.repository';
import type { ProductsRepository } from '../products/products.repository';
import type { StockService } from '../stock/stock.service';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { AuditService } from '../audit/audit.service';
import type { CashSessionsService } from '../cash-sessions/cash-sessions.service';
import type { FiscalService } from '../fiscal/fiscal.service';
import type { FiscalProfileService } from '../fiscal/fiscal-profile.service';
import type { FinanceService } from '../finance/finance.service';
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

function build(prod: Record<string, unknown> | null = product()) {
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
  // Runner executa o callback sem sessão (null) — como no fallback sem replica set.
  const tx = { run: jest.fn().mockImplementation((fn: (s: null) => unknown) => fn(null)) } as unknown as TransactionRunner;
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
  const service = new PosSaleService(
    repo, products, stock, tx, audit, cashSessions, fiscal, fiscalProfiles, finance,
  );
  return { service, repo, products, stock, audit, cashSessions, fiscal, fiscalProfiles, finance, created };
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
});
