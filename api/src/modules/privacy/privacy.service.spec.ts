import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { AuditService } from '../audit/audit.service';
import { PrivacyService } from './privacy.service';

const CUSTOMER_ID = '507f1f77bcf86cd799439011';
const CUSTOMER = {
  _id: new Types.ObjectId(CUSTOMER_ID),
  name: 'Maria Titular',
  email: 'maria@example.com',
  phone: '(85) 99999-9999',
  createdAt: new Date('2026-01-02T03:04:05Z'),
  passwordHash: '',
};
const ACTOR: AuthenticatedUser = {
  sub: CUSTOMER_ID,
  email: CUSTOMER.email,
  name: CUSTOMER.name,
  role: 'customer',
  tenantId: 'tenant-1',
};
const ORDER = {
  _id: new Types.ObjectId('507f1f77bcf86cd799439012'),
  createdAt: new Date('2026-02-01T10:00:00Z'),
  status: 'entregue', paymentStatus: 'pago', customerName: CUSTOMER.name,
  customerPhone: CUSTOMER.phone, customerEmail: CUSTOMER.email,
  deliveryMethod: 'entrega', address: { city: 'Fortaleza' }, pickupPoint: null,
  giftCard: null, deliveryDate: null, deliveryTimeWindow: null,
  items: [{ name: 'Rosas', variantLabel: null, quantity: 1, unitPrice: 5000 }],
  subtotal: 5000, discount: 0, deliveryFee: 1000, total: 6000,
};
const REGISTRATION = {
  _id: new Types.ObjectId('507f1f77bcf86cd799439013'),
  eventId: new Types.ObjectId('507f1f77bcf86cd799439014'),
  name: CUSTOMER.name, phone: CUSTOMER.phone, email: CUSTOMER.email,
};

function resolvedQuery<T>(value: T) {
  const query: Record<string, jest.Mock> = {};
  query.lean = jest.fn(() => query);
  query.sort = jest.fn(() => query);
  query.limit = jest.fn(() => query);
  query.session = jest.fn(() => query);
  query.exec = jest.fn().mockResolvedValue(value);
  return query;
}

function build() {
  const customers = {
    findById: jest.fn(),
    findOne: jest.fn(),
    deleteOne: jest.fn().mockReturnValue(resolvedQuery({ deletedCount: 1 })),
  };
  const orders = {
    find: jest.fn().mockReturnValue(resolvedQuery([ORDER])),
    countDocuments: jest.fn().mockReturnValue(resolvedQuery(0)),
    updateMany: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
  };
  const registrations = {
    find: jest.fn().mockReturnValue(resolvedQuery([REGISTRATION])),
    deleteMany: jest.fn().mockResolvedValue({ deletedCount: 1 }),
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const session = { id: 'session-1' };
  const tx = {
    run: jest.fn().mockImplementation((fn) => fn(session)),
  };
  const service = new PrivacyService(
    customers as never,
    orders as never,
    registrations as never,
    audit as unknown as AuditService,
    tx as unknown as TransactionRunner,
  );
  return { service, customers, orders, registrations, audit, tx, session };
}

describe('PrivacyService', () => {
  it('exporta somente campos previstos da conta, pedidos e inscrições', async () => {
    const { service, customers, orders, registrations, audit } = build();
    customers.findById.mockReturnValue(resolvedQuery(CUSTOMER));

    const result = await service.exportCustomer(CUSTOMER_ID, ACTOR, '127.0.0.1');

    expect(result.account).toEqual({
      name: CUSTOMER.name, email: CUSTOMER.email, phone: CUSTOMER.phone,
      createdAt: CUSTOMER.createdAt,
    });
    expect(result.orders).toEqual([expect.objectContaining({
      id: String(ORDER._id), total: 6000,
      items: [{ name: 'Rosas', variantLabel: null, quantity: 1, unitPrice: 5000 }],
    })]);
    expect(result.orders[0]).not.toHaveProperty('accessToken');
    expect(result.eventRegistrations).toEqual([expect.objectContaining({
      id: String(REGISTRATION._id), eventId: String(REGISTRATION.eventId),
    })]);
    expect(orders.find).toHaveBeenCalledWith(expect.objectContaining({
      $or: [{ customerId: new Types.ObjectId(CUSTOMER_ID) }, { customerEmail: CUSTOMER.email }],
    }));
    expect(registrations.find).toHaveBeenCalledWith({
      $or: [{ email: CUSTOMER.email }, { phone: CUSTOMER.phone }],
    });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'lgpd.export', actor: ACTOR, ip: '127.0.0.1', entityId: CUSTOMER_ID,
    }));
  });

  it('recusa exportação self-service de conta inexistente', async () => {
    const { service, customers } = build();
    customers.findById.mockReturnValue(resolvedQuery(null));

    await expect(service.exportCustomer(CUSTOMER_ID, ACTOR))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('normaliza contato e exporta convidado sem conta', async () => {
    const { service, customers, orders } = build();
    customers.findOne.mockReturnValue(resolvedQuery(null));

    const result = await service.exportSubject(
      { email: '  MARIA@EXAMPLE.COM ', phone: '  (85) 99999-9999  ' }, ACTOR,
    );

    expect(customers.findOne).toHaveBeenCalledWith({ email: CUSTOMER.email });
    expect(orders.find).toHaveBeenCalledWith({
      $or: [{ customerEmail: CUSTOMER.email }, { customerPhone: CUSTOMER.phone }],
    });
    expect(result.account).toBeNull();
  });

  it('exige ao menos um identificador exato do titular', async () => {
    const { service } = build();
    await expect(service.exportSubject({ email: '  ', phone: '' }, ACTOR))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa senha incorreta antes de iniciar a transação', async () => {
    const { service, customers, tx } = build();
    customers.findById.mockReturnValue(resolvedQuery({
      ...CUSTOMER, passwordHash: await bcrypt.hash('correta', 4),
    }));

    await expect(service.eraseCustomer(CUSTOMER_ID, 'incorreta', ACTOR))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.run).not.toHaveBeenCalled();
  });

  it('bloqueia anonimização atômica enquanto há pedido aberto', async () => {
    const { service, customers, orders } = build();
    customers.findById.mockReturnValue(resolvedQuery({
      ...CUSTOMER, passwordHash: await bcrypt.hash('correta', 4),
    }));
    orders.countDocuments.mockReturnValue(resolvedQuery(2));

    await expect(service.eraseCustomer(CUSTOMER_ID, 'correta', ACTOR))
      .rejects.toBeInstanceOf(ConflictException);
    expect(orders.updateMany).not.toHaveBeenCalled();
    expect(customers.deleteOne).not.toHaveBeenCalled();
  });

  it('anonimiza PII e remove conta e inscrições na mesma sessão', async () => {
    const { service, customers, orders, registrations, audit, session } = build();
    customers.findById.mockReturnValue(resolvedQuery({
      ...CUSTOMER, passwordHash: await bcrypt.hash('correta', 4),
    }));

    await expect(service.eraseCustomer(CUSTOMER_ID, 'correta', ACTOR, 'ip'))
      .resolves.toEqual({
        ordersAnonymized: 2, registrationsDeleted: 1, accountDeleted: true,
      });
    expect(orders.updateMany).toHaveBeenCalledWith(
      expect.any(Object),
      { $set: expect.objectContaining({
        customerName: 'Titular removido (LGPD)', customerPhone: '',
        customerEmail: null, address: null, giftCard: null, customerId: null,
        privacyErasedAt: expect.any(Date),
      }) },
      { session },
    );
    expect(registrations.deleteMany).toHaveBeenCalledWith(
      { $or: [{ email: CUSTOMER.email }, { phone: CUSTOMER.phone }] }, { session },
    );
    expect(customers.deleteOne).toHaveBeenCalledWith({ _id: CUSTOMER._id }, { session });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'lgpd.erase', summary: expect.stringContaining('2 pedido(s)'),
    }));
  });

  it('apaga titular de painel com conta usando filtro de conta e email', async () => {
    const { service, customers } = build();
    customers.findOne.mockReturnValue(resolvedQuery(CUSTOMER));

    await expect(service.eraseSubject({ email: CUSTOMER.email }, ACTOR))
      .resolves.toEqual({
        ordersAnonymized: 2, registrationsDeleted: 1, accountDeleted: true,
      });
    expect(customers.deleteOne).toHaveBeenCalled();
  });

  it('apaga convidado por telefone sem tentar remover conta', async () => {
    const { service, customers, orders, registrations, audit } = build();

    const result = await service.eraseSubject({ phone: CUSTOMER.phone }, ACTOR);

    expect(customers.findOne).not.toHaveBeenCalled();
    expect(customers.deleteOne).not.toHaveBeenCalled();
    expect(orders.updateMany).toHaveBeenCalledWith(
      { $or: [{ customerPhone: CUSTOMER.phone }] }, expect.any(Object), expect.any(Object),
    );
    expect(registrations.deleteMany).toHaveBeenCalledWith(
      { $or: [{ phone: CUSTOMER.phone }] }, expect.any(Object),
    );
    expect(result.accountDeleted).toBe(false);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      summary: expect.stringContaining('conta inexistente'),
    }));
  });

  it('não audita sucesso quando a transação falha e propaga o erro', async () => {
    const { service, tx, audit } = build();
    (tx.run as jest.Mock).mockRejectedValue(new Error('write conflict'));

    await expect(service.eraseSubject({ phone: CUSTOMER.phone }, ACTOR))
      .rejects.toThrow('write conflict');
    expect(audit.record).not.toHaveBeenCalled();
  });
});
