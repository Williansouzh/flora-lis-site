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
  const closed = [fakeSession({ id: 'closed-1', status: 'closed' })];
  const listQuery: Record<string, jest.Mock> = {};
  listQuery.sort = jest.fn(() => listQuery);
  listQuery.skip = jest.fn(() => listQuery);
  listQuery.limit = jest.fn(() => listQuery);
  listQuery.exec = jest.fn().mockResolvedValue(closed);
  const model = {
    create: createThrows
      ? jest.fn().mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }))
      : jest.fn().mockResolvedValue(session),
    findOne: jest.fn().mockResolvedValue(session),
    find: jest.fn().mockReturnValue(listQuery),
    countDocuments: jest.fn().mockResolvedValue(1),
  } as unknown as Model<CashSessionDocument>;
  const orders = {
    aggregate: jest.fn().mockResolvedValue(cashSales ? [{ total: cashSales }] : []),
  } as unknown as Model<OrderDocument>;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const service = new CashSessionsService(model, orders, audit);
  return { service, model, orders, audit, session, listQuery, closed };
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

  it('audita abertura com ator, IP e fundo informado', async () => {
    const { service, audit } = build();
    await service.open(OPERATOR, { openingFloat: 7500 }, '127.0.0.1');

    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'cash.open', actor: OPERATOR, ip: '127.0.0.1',
      summary: expect.stringContaining('7500'),
    }));
  });

  it('propaga erro de abertura que não é conflito de índice', async () => {
    const { service, model } = build();
    (model.create as jest.Mock).mockRejectedValue(new Error('mongo offline'));
    await expect(service.open(OPERATOR, { openingFloat: 5000 }))
      .rejects.toThrow('mongo offline');
  });

  it('retorna null quando o operador não possui caixa aberto', async () => {
    const { service, model } = build();
    (model.findOne as jest.Mock).mockResolvedValue(null);
    await expect(service.currentFor('u1')).resolves.toBeNull();
  });

  it.each([
    [{ _id: 'session-1' }, 'session-1'],
    [null, null],
  ])('resolve somente o id da sessão aberta: %p', async (row, expected) => {
    const { service, model } = build();
    const query: Record<string, jest.Mock> = {};
    query.select = jest.fn(() => query);
    query.lean = jest.fn().mockResolvedValue(row);
    (model.findOne as jest.Mock).mockReturnValue(query);

    await expect(service.currentSessionIdFor('u1')).resolves.toBe(expected);
    expect(model.findOne).toHaveBeenCalledWith({ operatorId: 'u1', status: 'open' });
    expect(query.select).toHaveBeenCalledWith('_id');
  });

  it.each([
    ['sangria', 'Sangria'],
    ['suprimento', 'Suprimento'],
  ] as const)('registra e audita movimento de %s', async (type, label) => {
    const { service, session, audit } = build();
    await service.addMovement(OPERATOR, {
      type, amount: 1500, reason: 'ajuste operacional',
    }, 'ip');

    expect(session.movements).toEqual([expect.objectContaining({
      type, amount: 1500, reason: 'ajuste operacional', by: 'Op', at: expect.any(Date),
    })]);
    expect(session.save).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'cash.movement', summary: expect.stringContaining(label),
    }));
  });

  it('usa motivo vazio quando movimento não informa justificativa', async () => {
    const { service, session } = build();
    await service.addMovement(OPERATOR, { type: 'suprimento', amount: 500 });
    expect(session.movements[0]).toEqual(expect.objectContaining({ reason: '' }));
  });

  it('recusa fechamento quando não existe caixa aberto', async () => {
    const { service, model } = build();
    (model.findOne as jest.Mock).mockResolvedValue(null);
    await expect(service.close(OPERATOR, { countedCash: 0 }))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('audita o fechamento depois de persistir valores derivados', async () => {
    const { service, session, audit } = build({ cashSales: 2000 });
    await service.close(OPERATOR, { countedCash: 11500 }, 'ip');

    expect(session.save).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'cash.close', ip: 'ip',
      summary: expect.stringMatching(/esperado 12000, contado 11500, diferença -500/),
    }));
  });

  it('lista fechamentos com paginação e limita a página a 100 itens', async () => {
    const { service, model, listQuery, closed } = build();
    await expect(service.listClosed(3, 150)).resolves.toEqual({
      items: closed, total: 1,
    });
    expect(model.find).toHaveBeenCalledWith({ status: 'closed' });
    expect(listQuery.sort).toHaveBeenCalledWith({ closedAt: -1 });
    expect(listQuery.skip).toHaveBeenCalledWith(300);
    expect(listQuery.limit).toHaveBeenCalledWith(100);
  });
});
