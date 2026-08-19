import {
  BadGatewayException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from 'src/common/roles';
import type { AuditService } from '../audit/audit.service';
import type { MercadoPagoService } from '../payments/mercadopago.service';
import type { PaymentLedgerService } from '../payments/payment-ledger.service';
import type { SettingsService } from '../settings/settings.service';
import { OrderRefundService } from './order-refund.service';
import type { OrdersRepository } from './orders.repository';
import type { OrderDocument } from './schemas/order.schema';

const ACTOR: AuthenticatedUser = {
  sub: 'user-1', email: 'operador@example.com', name: 'Operador',
  role: 'gerente', tenantId: 'tenant-1',
};
const ORDER = {
  id: 'order-1', customerName: 'Ana', total: 12500,
  gatewayPaymentId: 'payment-1', refundStatus: 'pending', refundAttempts: 1,
} as unknown as OrderDocument;

function build() {
  const repo = {
    markRefundUnavailable: jest.fn().mockResolvedValue(undefined),
    claimRefund: jest.fn().mockResolvedValue(ORDER),
    findById: jest.fn().mockResolvedValue(null),
    completeRefund: jest.fn().mockImplementation(() =>
      Promise.resolve({ ...ORDER, refundStatus: 'refunded' })),
    failRefund: jest.fn().mockResolvedValue(undefined),
  } as unknown as OrdersRepository;
  const mp = {
    refundPayment: jest.fn().mockResolvedValue({
      refundId: 'refund-1', status: 'approved', amount: 12500,
    }),
  } as unknown as MercadoPagoService;
  const settings = {
    getMercadoPagoAccessToken: jest.fn().mockResolvedValue('mp-token'),
  } as unknown as SettingsService;
  const audit = {
    record: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;
  const ledger = {
    requestRefund: jest.fn().mockResolvedValue({ _id: 'refund-1' }),
    completeRefund: jest.fn().mockResolvedValue(undefined),
    failRefund: jest.fn().mockResolvedValue(undefined),
  } as unknown as PaymentLedgerService;
  const service = new OrderRefundService(repo, mp, settings, audit, ledger);
  return { service, repo, mp, settings, audit, ledger };
}

describe('OrderRefundService', () => {
  it('é idempotente quando o pedido já está reembolsado', async () => {
    const { service, repo } = build();
    const refunded = { ...ORDER, refundStatus: 'refunded' } as OrderDocument;

    await expect(service.ensureFullRefund(refunded)).resolves.toBe(true);
    expect(repo.claimRefund).not.toHaveBeenCalled();
  });

  it('marca indisponível e bloqueia cancelamento sem referência do gateway', async () => {
    const { service, repo, audit } = build();
    const withoutGateway = { ...ORDER, gatewayPaymentId: null } as OrderDocument;

    await expect(service.ensureFullRefund(withoutGateway, ACTOR, '127.0.0.1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repo.markRefundUnavailable).toHaveBeenCalledWith(
      'order-1', 'Pagamento aprovado sem identificador do gateway.',
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.refund_failed', actor: ACTOR, ip: '127.0.0.1',
    }));
  });

  it('distingue pedido removido depois de perder a reserva', async () => {
    const { service, repo } = build();
    (repo.claimRefund as jest.Mock).mockResolvedValue(null);

    await expect(service.ensureFullRefund(ORDER))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('aceita o resultado vencedor quando outra instância já reembolsou', async () => {
    const { service, repo, mp } = build();
    (repo.claimRefund as jest.Mock).mockResolvedValue(null);
    (repo.findById as jest.Mock).mockResolvedValue({
      ...ORDER, refundStatus: 'refunded',
    });

    await expect(service.ensureFullRefund(ORDER)).resolves.toBe(true);
    expect(mp.refundPayment).not.toHaveBeenCalled();
  });

  it.each([
    ['processing', /já está em processamento/],
    ['failed', /não foi possível reservar/i],
  ])('recusa lease perdido no estado %s', async (refundStatus, message) => {
    const { service, repo } = build();
    (repo.claimRefund as jest.Mock).mockResolvedValue(null);
    (repo.findById as jest.Mock).mockResolvedValue({ ...ORDER, refundStatus });

    await expect(service.ensureFullRefund(ORDER)).rejects.toThrow(message);
  });

  it('faz reembolso integral com chave idempotente, persiste e audita', async () => {
    const { service, repo, mp, audit } = build();

    await expect(service.ensureFullRefund(ORDER, ACTOR, 'ip')).resolves.toBe(true);
    expect(mp.refundPayment).toHaveBeenCalledWith(
      'mp-token', 'payment-1', 'refund-order-1', 12500,
    );
    expect(repo.completeRefund).toHaveBeenCalledWith('order-1', 'refund-1');
    expect(repo.failRefund).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.refund_succeeded', entityId: 'order-1',
      summary: expect.stringContaining('refund-1'),
    }));
  });

  it('reconhece persistência vencedora após resposta ambígua local', async () => {
    const { service, repo, audit } = build();
    (repo.completeRefund as jest.Mock).mockResolvedValue(null);
    (repo.findById as jest.Mock).mockResolvedValue({
      ...ORDER, refundStatus: 'refunded',
    });

    await expect(service.ensureFullRefund(ORDER, ACTOR)).resolves.toBe(true);
    expect(repo.failRefund).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('agenda retry exponencial e remove credencial dos registros de falha', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-02T12:00:00Z'));
    const { service, repo, mp, audit } = build();
    (repo.claimRefund as jest.Mock).mockResolvedValue({
      ...ORDER, refundAttempts: 3,
    });
    (mp.refundPayment as jest.Mock).mockRejectedValue(
      new Error('gateway Bearer secret-token indisponível'),
    );

    await expect(service.ensureFullRefund(ORDER, ACTOR))
      .rejects.toBeInstanceOf(BadGatewayException);
    expect(repo.failRefund).toHaveBeenCalledWith(
      'order-1', 'gateway Bearer [redacted] indisponível',
      new Date('2026-08-02T12:02:00Z'),
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.refund_failed',
      summary: expect.not.stringContaining('secret-token'),
    }));
    jest.useRealTimers();
  });

  it('agenda retry se o gateway confirmou mas o resultado local não persistiu', async () => {
    const { service, repo } = build();
    (repo.completeRefund as jest.Mock).mockResolvedValue(null);

    await expect(service.ensureFullRefund(ORDER))
      .rejects.toBeInstanceOf(BadGatewayException);
    expect(repo.failRefund).toHaveBeenCalledWith(
      'order-1', expect.stringMatching(/não persistido localmente/), expect.any(Date),
    );
  });

  it('falha fechada quando a credencial não está configurada', async () => {
    const { service, settings, mp, repo } = build();
    (settings.getMercadoPagoAccessToken as jest.Mock).mockResolvedValue('');

    await expect(service.ensureFullRefund(ORDER))
      .rejects.toBeInstanceOf(BadGatewayException);
    expect(mp.refundPayment).not.toHaveBeenCalled();
    expect(repo.failRefund).toHaveBeenCalledTimes(1);
  });

  it('normaliza erros desconhecidos e limita mensagens persistidas', () => {
    const { service } = build();
    expect(service.safeRefundError({ code: 500 })).toBe(
      'Erro desconhecido no reembolso.',
    );
    expect(service.safeRefundError(new Error('x'.repeat(600)))).toHaveLength(500);
  });

  it('abre e conclui a devolução no ledger junto com a saga', async () => {
    const { service, ledger } = build();

    await service.ensureFullRefund(ORDER, ACTOR);

    expect(ledger.requestRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-1',
        amount: 12500,
        scope: 'full',
        method: 'gateway',
        actor: ACTOR,
        idempotencyKey: 'order-cancel:order-1:1',
      }),
    );
    expect(ledger.completeRefund).toHaveBeenCalledWith(
      { _id: 'refund-1' },
      'refund-1',
    );
  });

  it('gateway recusado marca a devolução como falha no ledger', async () => {
    const { service, mp, ledger } = build();
    (mp.refundPayment as jest.Mock).mockRejectedValue(new Error('recusado'));

    await expect(service.ensureFullRefund(ORDER)).rejects.toBeInstanceOf(
      BadGatewayException,
    );

    expect(ledger.failRefund).toHaveBeenCalledWith(
      { _id: 'refund-1' },
      'recusado',
    );
    expect(ledger.completeRefund).not.toHaveBeenCalled();
  });
});
