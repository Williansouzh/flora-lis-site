import { BadRequestException, ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { SettingsService } from '../settings/settings.service';
import type { DeliveryCapacityService } from './delivery-capacity.service';
import { DeliveryPromiseService } from './delivery-promise.service';
import type { DeliveryPromiseRepository } from './delivery-promise.repository';
import type { DeliveryPromiseDocument } from './schemas/delivery-promise.schema';

const PROMISE_ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const ZONE_ID = new Types.ObjectId('507f1f77bcf86cd799439021');
const DATE = '2030-05-12';

function promiseDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: PROMISE_ID,
    method: 'entrega',
    zipCode: '01310100',
    zoneId: ZONE_ID,
    zoneName: 'Centro',
    fee: 1500,
    date: DATE,
    window: 'manha',
    available: true,
    reasons: ['zone_matched'],
    state: 'quoted',
    acceptedOrderId: null,
    expiresAt: new Date(Date.now() + 10 * 60_000),
    createdAt: new Date('2026-08-19T12:00:00.000Z'),
    ...overrides,
  } as unknown as DeliveryPromiseDocument;
}

function build() {
  const promises = {
    create: jest.fn().mockImplementation((data: Record<string, unknown>) =>
      Promise.resolve(promiseDoc(data)),
    ),
    findById: jest.fn().mockResolvedValue(promiseDoc()),
    accept: jest
      .fn()
      .mockResolvedValue(promiseDoc({ state: 'accepted', acceptedOrderId: 'order-1' })),
    expire: jest.fn().mockResolvedValue(promiseDoc({ state: 'expired' })),
  } as unknown as DeliveryPromiseRepository;
  const zones = {
    findByZip: jest.fn().mockResolvedValue({ _id: ZONE_ID, fee: 1500, name: 'Centro' }),
  } as unknown as DeliveryZonesService;
  const capacity = {
    availability: jest.fn().mockResolvedValue([
      { window: 'manha', capacity: 5, reserved: 1, available: 4, blocked: false, closed: false },
    ]),
  } as unknown as DeliveryCapacityService;
  const settings = {
    getDeliveryFee: jest.fn().mockResolvedValue(2500),
  } as unknown as SettingsService;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const service = new DeliveryPromiseService(
    promises,
    zones,
    capacity,
    settings,
    outbox,
  );
  return { service, promises, zones, capacity, settings, outbox };
}

const QUOTE = {
  method: 'entrega' as const,
  zipCode: '01310-100',
  date: DATE,
  window: 'manha' as const,
};

describe('DeliveryPromiseService.quote', () => {
  it('cota pela zona, registra o motivo e publica o evento', async () => {
    const { service, promises, outbox } = build();

    const promise = await service.quote(QUOTE);

    expect(promise.fee).toBe(1500);
    expect(promises.create).toHaveBeenCalledWith(
      expect.objectContaining({
        fee: 1500,
        zipCode: '01310100',
        reasons: ['zone_matched', 'capacity_limited'],
        expiresAt: expect.any(Date),
      }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'delivery.promise.quoted' }),
      undefined,
    );
  });

  it('sem zona correspondente, usa a taxa padrão e diz por quê', async () => {
    const { service, promises, zones } = build();
    (zones.findByZip as jest.Mock).mockResolvedValue(null);

    await service.quote(QUOTE);

    expect(promises.create).toHaveBeenCalledWith(
      expect.objectContaining({ fee: 2500, reasons: ['zone_default_fee', 'capacity_limited'] }),
    );
  });

  it('retirada não cobra entrega nem consulta zona', async () => {
    const { service, promises, zones } = build();

    await service.quote({ method: 'retirada', date: DATE });

    expect(zones.findByZip).not.toHaveBeenCalled();
    expect(promises.create).toHaveBeenCalledWith(
      expect.objectContaining({ fee: 0, reasons: ['pickup_no_fee'] }),
    );
  });

  it.each([
    [{ blocked: true, closed: false, capacity: 5, available: 4 }, 'date_blocked'],
    [{ blocked: false, closed: true, capacity: 5, available: 4 }, 'window_closed'],
    [{ blocked: false, closed: false, capacity: 5, available: 0 }, 'capacity_full'],
  ])('marca indisponível quando %j', async (state, reason) => {
    const { service, capacity, promises } = build();
    (capacity.availability as jest.Mock).mockResolvedValue([
      { window: 'manha', reserved: 0, ...state },
    ]);

    await service.quote(QUOTE);

    expect(promises.create).toHaveBeenCalledWith(
      expect.objectContaining({ available: false, reasons: ['zone_matched', reason] }),
    );
  });

  it('janela sem regra sai como ilimitada e disponível', async () => {
    const { service, capacity, promises } = build();
    (capacity.availability as jest.Mock).mockResolvedValue([
      { window: 'manha', capacity: null, reserved: 0, available: null, blocked: false, closed: false },
    ]);

    await service.quote(QUOTE);

    expect(promises.create).toHaveBeenCalledWith(
      expect.objectContaining({ available: true, reasons: ['zone_matched', 'capacity_unlimited'] }),
    );
  });

  it('recusa data inválida e entrega sem CEP', async () => {
    const { service } = build();

    await expect(service.quote({ ...QUOTE, date: '12/05/2030' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.quote({ method: 'entrega', date: DATE }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('DeliveryPromiseService.accept', () => {
  const ORDER = {
    orderId: 'order-1',
    method: 'entrega' as const,
    date: DATE,
    window: 'manha' as const,
  };

  it('congela a promessa no pedido e publica a aceitação', async () => {
    const { service, outbox } = build();

    const snapshot = await service.accept(String(PROMISE_ID), ORDER);

    expect(snapshot).toMatchObject({
      promiseVersion: 'delivery-promise/v1',
      promiseId: String(PROMISE_ID),
      fee: 1500,
      zoneName: 'Centro',
      date: DATE,
      window: 'manha',
    });
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'delivery.promise.accepted' }),
      undefined,
    );
  });

  it('cotação vencida expira, publica e recusa o pedido', async () => {
    const { service, promises, outbox } = build();
    (promises.findById as jest.Mock).mockResolvedValue(
      promiseDoc({ expiresAt: new Date(Date.now() - 1000) }),
    );

    await expect(service.accept(String(PROMISE_ID), ORDER)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(promises.expire).toHaveBeenCalled();
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'delivery.promise.expired' }),
      undefined,
    );
  });

  it.each([
    [{ method: 'retirada' as const }, 'forma de entrega'],
    [{ date: '2030-05-13' }, 'data escolhida'],
    [{ window: 'tarde' as const }, 'janela escolhida'],
  ])('recusa cotação que não corresponde ao pedido (%j)', async (diff, message) => {
    const { service } = build();

    await expect(
      service.accept(String(PROMISE_ID), { ...ORDER, ...diff }),
    ).rejects.toThrow(message);
  });

  it('a mesma cotação não gera dois pedidos', async () => {
    const { service, promises } = build();
    (promises.accept as jest.Mock).mockResolvedValue(null);

    await expect(service.accept(String(PROMISE_ID), ORDER)).rejects.toThrow(
      'já foi utilizada',
    );
  });

  it('cotação inexistente é recusada', async () => {
    const { service, promises } = build();
    (promises.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.accept(String(PROMISE_ID), ORDER)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.load(String(PROMISE_ID))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('leitura recusa cotação já usada ou vencida antes de calcular preço', async () => {
    const { service, promises } = build();
    (promises.findById as jest.Mock).mockResolvedValue(
      promiseDoc({ state: 'accepted' }),
    );
    await expect(service.load(String(PROMISE_ID))).rejects.toThrow('já foi utilizada');

    (promises.findById as jest.Mock).mockResolvedValue(
      promiseDoc({ expiresAt: new Date(Date.now() - 1000) }),
    );
    await expect(service.load(String(PROMISE_ID))).rejects.toThrow('expirou');
  });
});
