import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import { DeliveryCapacityService } from './delivery-capacity.service';
import type { DeliveryCapacityRepository } from './delivery-capacity.repository';
import type { DeliveryCapacityRuleDocument } from './schemas/delivery-capacity-rule.schema';

const ZONE_ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const SLOT_ID = new Types.ObjectId('507f1f77bcf86cd799439021');
const RESERVATION_ID = new Types.ObjectId('507f1f77bcf86cd799439031');
/** Domingo (Dia das Mães) bem no futuro: o corte não pode ter passado. */
const DATE = '2030-05-12';

function ruleDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rule-1',
    kind: 'recurring',
    weekday: 0,
    date: null,
    window: null,
    zoneId: null,
    capacity: 2,
    cutoffMinutes: 0,
    isActive: true,
    toObject: () => ({ kind: 'recurring', weekday: 0, date: null }),
    ...overrides,
  } as unknown as DeliveryCapacityRuleDocument;
}

function build() {
  const repo = {
    listRules: jest.fn().mockResolvedValue([ruleDoc()]),
    findRulesFor: jest.fn().mockResolvedValue([ruleDoc()]),
    createRule: jest
      .fn()
      .mockImplementation((data: Record<string, unknown>) =>
        Promise.resolve(ruleDoc(data)),
      ),
    findRule: jest.fn().mockResolvedValue(ruleDoc()),
    updateRule: jest.fn().mockResolvedValue(ruleDoc()),
    deleteRule: jest.fn().mockResolvedValue(ruleDoc()),
    findSlot: jest.fn().mockResolvedValue({ _id: SLOT_ID, reserved: 1, capacity: 2, version: 1 }),
    ensureSlot: jest
      .fn()
      .mockResolvedValue({ _id: SLOT_ID, reserved: 0, capacity: 2, version: 0 }),
    holdSlot: jest.fn().mockResolvedValue({
      _id: SLOT_ID,
      date: DATE,
      window: 'manha',
      zoneId: null,
      reserved: 1,
      capacity: 2,
      version: 1,
    }),
    releaseSlot: jest.fn().mockResolvedValue({
      _id: SLOT_ID,
      date: DATE,
      window: 'manha',
      zoneId: null,
      reserved: 0,
      capacity: 2,
    }),
    createReservation: jest
      .fn()
      .mockResolvedValue({ reservation: { _id: RESERVATION_ID }, created: true }),
    updateReservationSlot: jest.fn().mockResolvedValue({}),
    findHeldByOrder: jest
      .fn()
      .mockResolvedValue([{ _id: RESERVATION_ID, slotId: SLOT_ID }]),
    releaseReservation: jest.fn().mockResolvedValue({ _id: RESERVATION_ID }),
  } as unknown as DeliveryCapacityRepository;
  const zones = {
    findByZip: jest.fn().mockResolvedValue({ _id: ZONE_ID }),
  } as unknown as DeliveryZonesService;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const service = new DeliveryCapacityService(repo, zones, outbox);
  return { service, repo, zones, outbox };
}

const INPUT = {
  orderId: 'order-1',
  date: DATE,
  window: 'manha' as const,
  zipCode: '01310-100',
};

describe('DeliveryCapacityService.reserveForOrder', () => {
  it('toma a vaga e publica a reserva na sessão do pedido', async () => {
    const { service, repo, outbox } = build();
    const session = { id: 'session-1' } as never;

    await expect(service.reserveForOrder(INPUT, session)).resolves.toMatchObject(
      { reserved: 1 },
    );

    expect(repo.holdSlot).toHaveBeenCalledWith(SLOT_ID, 0, session);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'delivery.slot.reserved' }),
      session,
    );
  });

  it('sem regra cadastrada não existe vaga a tomar', async () => {
    const { service, repo } = build();
    (repo.findRulesFor as jest.Mock).mockResolvedValue([]);

    await expect(service.reserveForOrder(INPUT)).resolves.toBeNull();
    expect(repo.createReservation).not.toHaveBeenCalled();
  });

  it('data em blackout recusa o pedido', async () => {
    const { service, repo } = build();
    (repo.findRulesFor as jest.Mock).mockResolvedValue([
      ruleDoc({ kind: 'blackout', weekday: null, date: DATE }),
    ]);

    await expect(service.reserveForOrder(INPUT)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.holdSlot).not.toHaveBeenCalled();
  });

  it('janela lotada recusa e devolve a reserva aberta', async () => {
    const { service, repo } = build();
    (repo.ensureSlot as jest.Mock).mockResolvedValue({
      _id: SLOT_ID,
      reserved: 2,
      capacity: 2,
      version: 3,
    });
    (repo.holdSlot as jest.Mock).mockResolvedValue(null);

    await expect(service.reserveForOrder(INPUT)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.releaseReservation).toHaveBeenCalledWith(
      RESERVATION_ID,
      undefined,
    );
  });

  it('prazo vencido recusa antes de tocar no slot', async () => {
    const { service, repo } = build();
    (repo.findRulesFor as jest.Mock).mockResolvedValue([
      ruleDoc({ kind: 'date', weekday: null, date: '2020-01-05' }),
    ]);

    await expect(
      service.reserveForOrder({ ...INPUT, date: '2020-01-05' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.ensureSlot).not.toHaveBeenCalled();
  });

  it('replay do mesmo pedido não toma uma segunda vaga', async () => {
    const { service, repo } = build();
    (repo.createReservation as jest.Mock).mockResolvedValue({
      reservation: { _id: RESERVATION_ID },
      created: false,
    });

    await expect(service.reserveForOrder(INPUT)).resolves.toBeNull();
    expect(repo.holdSlot).not.toHaveBeenCalled();
  });

  it('data inválida não reserva nada', async () => {
    const { service, repo } = build();

    await expect(
      service.reserveForOrder({ ...INPUT, date: '10/05/2026' }),
    ).resolves.toBeNull();
    expect(repo.findRulesFor).not.toHaveBeenCalled();
  });
});

describe('DeliveryCapacityService — disponibilidade e liberação', () => {
  it('mostra capacidade, uso e prazo de cada janela', async () => {
    const { service } = build();

    const windows = await service.availability(DATE, '01310-100');

    expect(windows).toHaveLength(3);
    expect(windows[0]).toMatchObject({
      window: 'manha',
      capacity: 2,
      reserved: 1,
      available: 1,
      blocked: false,
    });
  });

  it('sem regra, a janela aparece como ilimitada', async () => {
    const { service, repo } = build();
    (repo.findRulesFor as jest.Mock).mockResolvedValue([]);

    const windows = await service.availability(DATE);

    expect(windows[0]).toMatchObject({
      capacity: null,
      available: null,
      reserved: 0,
    });
  });

  it('blackout aparece bloqueado na vitrine', async () => {
    const { service, repo } = build();
    (repo.findRulesFor as jest.Mock).mockResolvedValue([
      ruleDoc({ kind: 'blackout', weekday: null, date: DATE }),
    ]);

    const windows = await service.availability(DATE);

    expect(windows.every((entry) => entry.blocked)).toBe(true);
  });

  it('cancelamento devolve a vaga e publica a liberação', async () => {
    const { service, repo, outbox } = build();

    await service.releaseForOrder('order-1');

    expect(repo.releaseSlot).toHaveBeenCalledWith(SLOT_ID, undefined);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'delivery.slot.released' }),
      undefined,
    );
  });

  it('quem perde a corrida do cancelamento não devolve vaga duas vezes', async () => {
    const { service, repo } = build();
    (repo.releaseReservation as jest.Mock).mockResolvedValue(null);

    await service.releaseForOrder('order-1');

    expect(repo.releaseSlot).not.toHaveBeenCalled();
  });
});

describe('DeliveryCapacityService — regras', () => {
  it('blackout publica evento próprio ao ser criado', async () => {
    const { service, outbox } = build();

    await service.createRule({ kind: 'blackout', date: DATE, capacity: 0 });

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'delivery.blackout.created' }),
    );
  });

  it('regra recorrente sem dia da semana é recusada', async () => {
    const { service } = build();

    await expect(
      service.createRule({ kind: 'recurring', capacity: 5 }),
    ).rejects.toThrow('dia da semana');
  });

  it('regra de data sem data válida é recusada', async () => {
    const { service } = build();

    await expect(
      service.createRule({ kind: 'date', date: '10/05/2026', capacity: 5 }),
    ).rejects.toThrow('AAAA-MM-DD');
  });

  it('atualizar e remover regra inexistente devolve 404', async () => {
    const { service, repo } = build();
    (repo.findRule as jest.Mock).mockResolvedValue(null);
    (repo.deleteRule as jest.Mock).mockResolvedValue(null);

    await expect(service.updateRule('rule-1', { capacity: 3 })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.removeRule('rule-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
