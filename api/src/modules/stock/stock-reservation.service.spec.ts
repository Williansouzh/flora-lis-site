import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { TenantsService } from '../tenants/tenants.service';
import type { StockReservationDocument } from './schemas/stock-reservation.schema';
import type { StockBalanceService } from './stock-balance.service';
import type { StockBalancesRepository } from './stock-balances.repository';
import { StockReservationService } from './stock-reservation.service';
import type { StockReservationsRepository } from './stock-reservations.repository';

const ITEM_ID = new Types.ObjectId('507f1f77bcf86cd799439021');
const LOCATION_ID = new Types.ObjectId('507f1f77bcf86cd799439031');
const PRODUCT_ID = '507f1f77bcf86cd799439011';
const ORDER_ID = '507f1f77bcf86cd799439099';
const TARGET = { inventoryItemId: ITEM_ID, locationId: LOCATION_ID };

const RESERVATION = {
  _id: new Types.ObjectId('507f1f77bcf86cd799439041'),
  inventoryItemId: ITEM_ID,
  locationId: LOCATION_ID,
  ownerType: 'order',
  ownerId: ORDER_ID,
  productId: new Types.ObjectId(PRODUCT_ID),
  quantity: 2,
  state: 'held',
} as unknown as StockReservationDocument;

const ACTOR: AuthenticatedUser = {
  sub: 'user-1',
  email: 'gerente@example.com',
  name: 'Gerente',
  role: 'gerente',
  tenantId: 'tenant-1',
};

const TENANT = {
  id: '507f1f77bcf86cd799439011',
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
};

function build() {
  const reservations = {
    create: jest
      .fn()
      .mockResolvedValue({ reservation: RESERVATION, created: true }),
    findByKey: jest.fn().mockResolvedValue(RESERVATION),
    findById: jest.fn().mockResolvedValue(RESERVATION),
    listHeld: jest.fn().mockResolvedValue([RESERVATION]),
    findExpired: jest.fn().mockResolvedValue([]),
    settle: jest
      .fn()
      .mockImplementation((_id, state: string) =>
        Promise.resolve({ ...RESERVATION, state }),
      ),
  } as unknown as StockReservationsRepository;
  const balances = {
    ensure: jest.fn().mockResolvedValue({ version: 3 }),
    hold: jest.fn().mockResolvedValue({ reserved: 2, available: 3 }),
    commitHold: jest.fn().mockResolvedValue({ onHand: 3, reserved: 0, available: 3 }),
    releaseHold: jest.fn().mockResolvedValue({ reserved: 0, available: 5 }),
  } as unknown as StockBalancesRepository;
  const balanceService = {
    resolveTarget: jest.fn().mockResolvedValue(TARGET),
    publishChanged: jest.fn().mockResolvedValue(undefined),
    ensureOpeningBalance: jest.fn().mockResolvedValue(undefined),
  } as unknown as StockBalanceService;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([TENANT]),
  } as unknown as TenantsService;
  const metrics = {
    stockBalanceWriteFailed: jest.fn(),
    stockBalanceDivergenceDetected: jest.fn(),
    stockReservationExpired: jest.fn(),
  } as unknown as OperationalMetricsService;
  const service = new StockReservationService(
    reservations,
    balances,
    balanceService,
    outbox,
    tenants,
    metrics,
  );
  return { service, reservations, balances, balanceService, outbox, tenants, metrics };
}

const INPUT = {
  orderId: ORDER_ID,
  index: 0,
  productId: PRODUCT_ID,
  productName: 'Rosas',
  quantity: 2,
  resultingStock: 3,
};

describe('StockReservationService.reserveForOrder', () => {
  it('segura o saldo e publica a reserva na sessão do pedido', async () => {
    const { service, reservations, balances, outbox } = build();
    const session = { id: 'session-1' } as never;

    await expect(service.reserveForOrder(INPUT, session)).resolves.toBe(
      RESERVATION,
    );

    expect(reservations.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerType: 'order',
        ownerId: ORDER_ID,
        quantity: 2,
        idempotencyKey: `order:${ORDER_ID}:reservation:0`,
        expiresAt: expect.any(Date),
      }),
      session,
    );
    expect(balances.hold).toHaveBeenCalledWith(
      ITEM_ID,
      LOCATION_ID,
      2,
      3,
      session,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'inventory.reservation.created' }),
      session,
    );
  });

  it('semeia o saldo do produto que nunca se moveu antes de segurar', async () => {
    const { service, balanceService } = build();

    await service.reserveForOrder(INPUT);

    // Estoque de antes do pedido: o que sobrou (3) mais o que saiu (2).
    expect(balanceService.ensureOpeningBalance).toHaveBeenCalledWith(
      TARGET,
      expect.objectContaining({ openingOnHand: 5 }),
      expect.any(Date),
      undefined,
    );
  });

  it('replay do mesmo item não segura saldo duas vezes', async () => {
    const { service, reservations, balances, outbox } = build();
    (reservations.create as jest.Mock).mockResolvedValue({
      reservation: RESERVATION,
      created: false,
    });

    await expect(service.reserveForOrder(INPUT)).resolves.toBe(RESERVATION);
    expect(balances.hold).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('sem alvo de projection não existe reserva', async () => {
    const { service, balanceService, reservations } = build();
    (balanceService.resolveTarget as jest.Mock).mockResolvedValue(null);

    await expect(service.reserveForOrder(INPUT)).resolves.toBeNull();
    expect(reservations.create).not.toHaveBeenCalled();
  });

  it('saldo projetado insuficiente encerra a reserva e acusa divergência', async () => {
    const { service, balances, reservations, metrics } = build();
    (balances.hold as jest.Mock).mockResolvedValue(null);

    await expect(service.reserveForOrder(INPUT)).resolves.toBeNull();
    expect(reservations.settle).toHaveBeenCalledWith(
      RESERVATION._id,
      'released',
      'saldo projetado insuficiente',
      undefined,
    );
    expect(metrics.stockBalanceDivergenceDetected).toHaveBeenCalled();
  });

  it('falha de infraestrutura não derruba o checkout', async () => {
    const { service, balanceService, metrics } = build();
    (balanceService.resolveTarget as jest.Mock).mockRejectedValue(
      new Error('mongo fora'),
    );

    await expect(service.reserveForOrder(INPUT)).resolves.toBeNull();
    expect(metrics.stockBalanceWriteFailed).toHaveBeenCalled();
  });
});

describe('StockReservationService.commitForOrder', () => {
  it('consome o hold num único CAS e publica os dois eventos', async () => {
    const { service, balances, outbox, balanceService } = build();

    await expect(
      service.commitForOrder(ORDER_ID, 0, 'movement-1', new Date()),
    ).resolves.toBe(true);

    expect(balances.commitHold).toHaveBeenCalledWith(
      ITEM_ID,
      LOCATION_ID,
      2,
      3,
      expect.any(Date),
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'inventory.reservation.committed' }),
      undefined,
    );
    expect(balanceService.publishChanged).toHaveBeenCalledWith(
      TARGET,
      expect.objectContaining({ onHand: 3 }),
      expect.objectContaining({ movementId: 'movement-1', delta: -2 }),
      undefined,
    );
  });

  it('pedido sem reserva deixa o delta para o caminho normal', async () => {
    const { service, reservations, balances } = build();
    (reservations.findByKey as jest.Mock).mockResolvedValue(null);

    await expect(
      service.commitForOrder(ORDER_ID, 0, 'movement-1', new Date()),
    ).resolves.toBe(false);
    expect(balances.commitHold).not.toHaveBeenCalled();
  });

  it('reserva já encerrada não é consumida de novo', async () => {
    const { service, reservations, balances } = build();
    (reservations.findByKey as jest.Mock).mockResolvedValue({
      ...RESERVATION,
      state: 'committed',
    });

    await expect(
      service.commitForOrder(ORDER_ID, 0, 'movement-1', new Date()),
    ).resolves.toBe(false);
    expect(balances.commitHold).not.toHaveBeenCalled();
  });

  it('saldo que recusa o consumo vira divergência, não silêncio', async () => {
    const { service, balances, metrics } = build();
    (balances.commitHold as jest.Mock).mockResolvedValue(null);

    await expect(
      service.commitForOrder(ORDER_ID, 0, 'movement-1', new Date()),
    ).resolves.toBe(false);
    expect(metrics.stockBalanceDivergenceDetected).toHaveBeenCalled();
  });
});

describe('StockReservationService — liberação e expiração', () => {
  it('cancelamento devolve o saldo disponível', async () => {
    const { service, balances, outbox } = build();

    await service.releaseForOrder(ORDER_ID, 0);

    expect(balances.releaseHold).toHaveBeenCalledWith(
      ITEM_ID,
      LOCATION_ID,
      2,
      3,
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'inventory.reservation.released' }),
      undefined,
    );
  });

  it('reserva já consumida não devolve saldo no cancelamento', async () => {
    const { service, reservations, balances } = build();
    (reservations.findByKey as jest.Mock).mockResolvedValue({
      ...RESERVATION,
      state: 'committed',
    });

    await service.releaseForOrder(ORDER_ID, 0);

    expect(balances.releaseHold).not.toHaveBeenCalled();
  });

  it('quem perde a corrida do encerramento não devolve saldo duas vezes', async () => {
    const { service, reservations, balances } = build();
    (reservations.settle as jest.Mock).mockResolvedValue(null);

    await service.releaseForOrder(ORDER_ID, 0);

    expect(balances.releaseHold).not.toHaveBeenCalled();
  });

  it('expira reservas vencidas e conta a métrica', async () => {
    const { service, reservations, balances, metrics } = build();
    (reservations.findExpired as jest.Mock).mockResolvedValue([RESERVATION]);

    await expect(service.expireDue()).resolves.toBe(1);
    expect(balances.releaseHold).toHaveBeenCalled();
    expect(metrics.stockReservationExpired).toHaveBeenCalledWith(1);
  });

  it('sem reserva vencida, nada é publicado', async () => {
    const { service, outbox, metrics } = build();

    await expect(service.expireDue()).resolves.toBe(0);
    expect(outbox.enqueue).not.toHaveBeenCalled();
    expect(metrics.stockReservationExpired).not.toHaveBeenCalled();
  });

  it('varre loja por loja e não sobrepõe execuções', async () => {
    const { service, reservations, tenants } = build();
    let release: () => void = () => undefined;
    (reservations.findExpired as jest.Mock).mockImplementation(
      () => new Promise((resolve) => {
        release = () => resolve([]);
      }),
    );

    const first = service.expireDueReservations();
    await Promise.resolve();
    await service.expireDueReservations();
    release();
    await first;

    expect(tenants.listActive).toHaveBeenCalledTimes(1);
  });

  it('suporte libera reserva presa e recusa id inexistente', async () => {
    const { service, reservations } = build();

    await expect(service.releaseById('507f1f77bcf86cd799439041', ACTOR))
      .resolves.toMatchObject({ state: 'released' });
    expect(reservations.settle).toHaveBeenCalledWith(
      RESERVATION._id,
      'released',
      'liberada por gerente',
      undefined,
    );

    (reservations.findById as jest.Mock).mockResolvedValue(null);
    await expect(
      service.releaseById('507f1f77bcf86cd799439041', ACTOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reserva já encerrada não pode ser liberada pelo suporte', async () => {
    const { service, reservations } = build();
    (reservations.settle as jest.Mock).mockResolvedValue(null);

    await expect(
      service.releaseById('507f1f77bcf86cd799439041', ACTOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
