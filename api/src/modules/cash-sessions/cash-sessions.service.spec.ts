import { ConflictException, NotFoundException } from '@nestjs/common';
import { CashSessionsService } from './cash-sessions.service';
import type { Model } from 'mongoose';
import type { CashSessionDocument } from './schemas/cash-session.schema';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { AuditService } from '../audit/audit.service';

const OPERATOR = { sub: 'u1', email: 'op@loja.com', name: 'Op', role: 'gerente' as const };

function fakeSession(over: Record<string, unknown> = {}) {
  return {
    id: 's1',
    operatorId: 'u1',
    operatorName: 'Op',
    openingFloat: 10000,
    movements: [] as { type: string; amount: number }[],
    status: 'open',
    save: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
}

function build({ session = fakeSession(), cashSales = 0, createThrows = false } = {}) {
  const model = {
    create: createThrows
      ? jest.fn().mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }))
      : jest.fn().mockResolvedValue(session),
    findOne: jest.fn().mockResolvedValue(session),
  } as unknown as Model<CashSessionDocument>;
  const orders = {
    aggregate: jest.fn().mockResolvedValue(cashSales ? [{ total: cashSales }] : []),
  } as unknown as Model<OrderDocument>;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const service = new CashSessionsService(model, orders, audit);
  return { service, model, orders, audit, session };
}

describe('CashSessionsService', () => {
  it('abre o caixa: esperado = fundo quando não há vendas nem movimentos', async () => {
    const { service } = build();
    const view = await service.open(OPERATOR, { openingFloat: 10000 });
    expect(view.expectedCash).toBe(10000);
    expect(view.cashSales).toBe(0);
  });

  it('recusa abrir um segundo caixa (índice único)', async () => {
    const { service } = build({ createThrows: true });
    await expect(
      service.open(OPERATOR, { openingFloat: 5000 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('esperado = fundo + vendas em dinheiro + suprimentos − sangrias', async () => {
    const session = fakeSession({
      movements: [
        { type: 'suprimento', amount: 5000 },
        { type: 'sangria', amount: 2000 },
      ],
    });
    const { service } = build({ session, cashSales: 8000 });
    const view = await service.currentFor('u1');
    // 10000 + 8000 + 5000 − 2000
    expect(view?.expectedCash).toBe(21000);
    expect(view?.cashSales).toBe(8000);
  });

  it('fecha o caixa e calcula a diferença (contado − esperado)', async () => {
    const session = fakeSession({ movements: [{ type: 'suprimento', amount: 5000 }] });
    const { service } = build({ session, cashSales: 8000 });
    const view = await service.close(OPERATOR, { countedCash: 23500 });
    // esperado = 10000 + 8000 + 5000 = 23000; diferença = 23500 − 23000
    expect(view.session.expectedCash).toBe(23000);
    expect(view.session.difference).toBe(500);
    expect(view.session.status).toBe('closed');
  });

  it('sangria sem caixa aberto falha', async () => {
    const { service, model } = build();
    (model.findOne as jest.Mock).mockResolvedValue(null);
    await expect(
      service.addMovement(OPERATOR, { type: 'sangria', amount: 1000 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
