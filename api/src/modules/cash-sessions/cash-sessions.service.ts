import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import {
  CashSession,
  CashSessionDocument,
} from './schemas/cash-session.schema';
import {
  CashMovementDto,
  CloseCashSessionDto,
  OpenCashSessionDto,
} from './dto/cash-session.dto';

/** Sessão + valores derivados para exibição no painel. */
export interface CashSessionView {
  session: CashSessionDocument;
  /** Total recebido em dinheiro nas vendas ligadas à sessão (centavos). */
  cashSales: number;
  /** Dinheiro que DEVERIA estar na gaveta agora (centavos). */
  expectedCash: number;
}

/**
 * Controle de caixa do PDV: abertura (fundo de troco), sangria/suprimento e
 * fechamento com conferência. O esperado é derivado das vendas em dinheiro
 * ligadas à sessão (`Order.cashSessionId`) mais os movimentos — nunca digitado.
 */
@Injectable()
export class CashSessionsService {
  constructor(
    @InjectModel(CashSession.name)
    private readonly model: Model<CashSessionDocument>,
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
    private readonly audit: AuditService,
  ) {}

  async open(
    operator: AuthenticatedUser,
    dto: OpenCashSessionDto,
    ip?: string,
  ): Promise<CashSessionView> {
    try {
      const session = await this.model.create({
        operatorId: operator.sub,
        operatorName: operator.name,
        openingFloat: dto.openingFloat,
        status: 'open',
      });
      await this.audit.record({
        action: 'cash.open',
        actor: operator,
        ip,
        entity: 'tenant',
        entityId: session.id as string,
        summary: `Caixa aberto com fundo de ${dto.openingFloat} centavos.`,
      });
      return this.enrich(session);
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('Você já tem um caixa aberto.');
      }
      throw err;
    }
  }

  /** Sessão aberta do operador (ou null), já com valores derivados. */
  async currentFor(operatorId: string): Promise<CashSessionView | null> {
    const session = await this.model.findOne({ operatorId, status: 'open' });
    return session ? this.enrich(session) : null;
  }

  /** Id da sessão aberta do operador — usado pelo PDV para carimbar a venda. */
  async currentSessionIdFor(operatorId: string): Promise<string | null> {
    const session = await this.model
      .findOne({ operatorId, status: 'open' })
      .select('_id')
      .lean();
    return session ? String(session._id) : null;
  }

  async addMovement(
    operator: AuthenticatedUser,
    dto: CashMovementDto,
    ip?: string,
  ): Promise<CashSessionView> {
    const session = await this.model.findOne({
      operatorId: operator.sub,
      status: 'open',
    });
    if (!session) throw new NotFoundException('Nenhum caixa aberto.');

    session.movements.push({
      type: dto.type,
      amount: dto.amount,
      reason: dto.reason ?? '',
      at: new Date(),
      by: operator.name,
    });
    await session.save();

    await this.audit.record({
      action: 'cash.movement',
      actor: operator,
      ip,
      entity: 'tenant',
      entityId: session.id as string,
      summary: `${dto.type === 'sangria' ? 'Sangria' : 'Suprimento'} de ${dto.amount} centavos.`,
    });
    return this.enrich(session);
  }

  async close(
    operator: AuthenticatedUser,
    dto: CloseCashSessionDto,
    ip?: string,
  ): Promise<CashSessionView> {
    const session = await this.model.findOne({
      operatorId: operator.sub,
      status: 'open',
    });
    if (!session) throw new NotFoundException('Nenhum caixa aberto.');

    const { expectedCash } = await this.enrich(session);
    session.status = 'closed';
    session.closedAt = new Date();
    session.countedCash = dto.countedCash;
    session.expectedCash = expectedCash;
    session.difference = dto.countedCash - expectedCash;
    await session.save();

    await this.audit.record({
      action: 'cash.close',
      actor: operator,
      ip,
      entity: 'tenant',
      entityId: session.id as string,
      summary: `Caixa fechado: esperado ${expectedCash}, contado ${dto.countedCash}, diferença ${session.difference} centavos.`,
    });
    return this.enrich(session);
  }

  /** Sessões fechadas recentes (relatório). */
  async listClosed(page = 1, limit = 20): Promise<{ items: CashSessionDocument[]; total: number }> {
    const filter = { status: 'closed' as const };
    const [items, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ closedAt: -1 })
        .skip((page - 1) * limit)
        .limit(Math.min(limit, 100))
        .exec(),
      this.model.countDocuments(filter),
    ]);
    return { items, total };
  }

  private async enrich(session: CashSessionDocument): Promise<CashSessionView> {
    const cashSales = await this.cashSalesFor(session.id as string);
    const suprimentos = session.movements
      .filter((m) => m.type === 'suprimento')
      .reduce((s, m) => s + m.amount, 0);
    const sangrias = session.movements
      .filter((m) => m.type === 'sangria')
      .reduce((s, m) => s + m.amount, 0);
    const expectedCash =
      session.openingFloat + cashSales + suprimentos - sangrias;
    return { session, cashSales, expectedCash };
  }

  /** Soma do dinheiro recebido nas vendas ligadas à sessão (tenant-escopado). */
  private async cashSalesFor(sessionId: string): Promise<number> {
    const rows = await this.orders.aggregate<{ total: number }>([
      { $match: { cashSessionId: sessionId } },
      { $unwind: '$payments' },
      { $match: { 'payments.method': 'dinheiro' } },
      { $group: { _id: null, total: { $sum: '$payments.amount' } } },
    ]);
    return rows[0]?.total ?? 0;
  }
}
