import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { StateTransitionsRepository } from '../state-transitions/state-transitions.repository';
import type { StockReservationService } from '../stock/stock-reservation.service';
import type { StockService } from '../stock/stock.service';
import { ProductionService } from './production.service';
import type { ProductionRepository } from './production.repository';
import type { AssemblyJobDocument } from './schemas/assembly-job.schema';

const JOB_ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const ORDER_ID = new Types.ObjectId('507f1f77bcf86cd799439022');
const ROSA = '507f1f77bcf86cd799439033';

const ACTOR: AuthenticatedUser = {
  sub: 'user-1',
  email: 'florista@example.com',
  name: 'Florista',
  role: 'gerente',
  tenantId: 'tenant-1',
};

function job(overrides: Record<string, unknown> = {}) {
  return {
    _id: JOB_ID,
    orderId: ORDER_ID,
    orderItemIndex: 0,
    quantity: 2,
    state: 'planned',
    version: 0,
    dueDate: '2030-05-12',
    compositionVersionId: 'version-1',
    compositionVersion: 3,
    lines: [
      {
        inventoryItemId: ROSA,
        quantityPerUnit: 10,
        unit: 'stem',
        expectedWastePercent: 20,
        required: true,
        flexibleGroup: null,
      },
    ],
    ...overrides,
  } as unknown as AssemblyJobDocument;
}

function build() {
  const repo = {
    ensure: jest.fn().mockResolvedValue({ job: job(), created: true }),
    findById: jest.fn().mockResolvedValue(job()),
    findByOrderItem: jest.fn().mockResolvedValue(null),
    list: jest.fn().mockResolvedValue([job()]),
    transition: jest
      .fn()
      .mockImplementation((_id, _from, to: string) =>
        Promise.resolve(job({ state: to, version: 1 })),
      ),
    createAllocation: jest
      .fn()
      .mockResolvedValue({ allocation: { _id: 'allocation-1' }, created: true }),
    findHeldAllocations: jest.fn().mockResolvedValue([
      {
        _id: new Types.ObjectId('507f1f77bcf86cd799439055'),
        inventoryItemId: new Types.ObjectId(ROSA),
        quantity: 24,
        reservationId: new Types.ObjectId('507f1f77bcf86cd799439066'),
      },
    ]),
    markAllocationConsumed: jest.fn().mockResolvedValue({}),
    recordConsumption: jest.fn().mockImplementation((data: Record<string, unknown>) =>
      Promise.resolve({ consumption: data, created: true }),
    ),
    listConsumptions: jest
      .fn()
      .mockResolvedValue([{ quantity: 26, expectedQuantity: 24, totalCost: 2600 }]),
    recordWaste: jest.fn().mockImplementation((data: Record<string, unknown>) =>
      Promise.resolve({ waste: data, created: true }),
    ),
    listWaste: jest.fn().mockResolvedValue([]),
    listAllocations: jest.fn().mockResolvedValue([]),
    releaseAllocations: jest.fn().mockResolvedValue(undefined),
  } as unknown as ProductionRepository;
  const reservations = {
    reserveForAssembly: jest.fn().mockResolvedValue({ _id: 'reservation-1' }),
    releaseForOwner: jest.fn().mockResolvedValue(undefined),
  } as unknown as StockReservationService;
  const stock = {
    consumeMaterial: jest.fn().mockResolvedValue({
      movement: { _id: new Types.ObjectId('507f1f77bcf86cd799439044') },
      quantity: 24,
      totalCost: 2400,
    }),
  } as unknown as StockService;
  const transitions = {
    findByIdempotencyKey: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({}),
  } as unknown as StateTransitionsRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const service = new ProductionService(
    repo,
    reservations,
    stock,
    transitions,
    outbox,
  );
  return { service, repo, reservations, stock, transitions, outbox };
}

describe('ProductionService.planForOrderItem', () => {
  it('planeja um job por item e publica o evento', async () => {
    const { service, repo, outbox } = build();

    await service.planForOrderItem({
      orderId: String(ORDER_ID),
      orderItemIndex: 0,
      variantId: 'var_1',
      productName: 'Buquê',
      quantity: 2,
      dueDate: '2030-05-12',
      composition: {
        versionId: 'version-1',
        version: 3,
        lines: [
          {
            inventoryItemId: ROSA,
            quantity: 10,
            unit: 'stem',
            expectedWastePercent: 20,
            required: true,
            flexibleGroup: null,
          },
        ],
      },
    });

    // A receita entra congelada: o job guarda a versão do pedido.
    expect(repo.ensure).toHaveBeenCalledWith(
      expect.objectContaining({
        compositionVersionId: 'version-1',
        compositionVersion: 3,
        state: 'planned',
      }),
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'assembly.planned' }),
      undefined,
    );
  });

  it('replay do checkout não cria um segundo job', async () => {
    const { service, repo, outbox } = build();
    (repo.ensure as jest.Mock).mockResolvedValue({ job: job(), created: false });

    await service.planForOrderItem({
      orderId: String(ORDER_ID),
      orderItemIndex: 0,
      variantId: null,
      productName: 'Buquê',
      quantity: 1,
      dueDate: null,
      composition: { versionId: 'v', version: 1, lines: [] },
    });

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});

describe('ProductionService.allocate', () => {
  it('separa material com a perda esperada e avança para allocated', async () => {
    const { service, reservations, repo } = build();

    const result = await service.allocate(String(JOB_ID), ACTOR);

    // 10 hastes + 20% de perda, vezes 2 unidades = 24.
    expect(reservations.reserveForAssembly).toHaveBeenCalledWith(
      expect.objectContaining({
        quantity: 24,
        idempotencyKey: `assembly:${String(JOB_ID)}:0`,
      }),
    );
    expect(repo.createAllocation).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 24, state: 'held' }),
    );
    expect(result.state).toBe('allocated');
  });

  it('material obrigatório sem saldo bloqueia o job', async () => {
    const { service, reservations, repo } = build();
    (reservations.reserveForAssembly as jest.Mock).mockResolvedValue(null);

    const result = await service.allocate(String(JOB_ID), ACTOR);

    expect(repo.createAllocation).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'released', reservationId: null }),
    );
    expect(result.state).toBe('blocked');
  });

  it('linha opcional sem saldo não bloqueia', async () => {
    const { service, repo, reservations } = build();
    (repo.findById as jest.Mock).mockResolvedValue(
      job({
        lines: [
          {
            inventoryItemId: ROSA,
            quantityPerUnit: 1,
            unit: 'unit',
            expectedWastePercent: 0,
            required: false,
            flexibleGroup: null,
          },
        ],
      }),
    );
    (reservations.reserveForAssembly as jest.Mock).mockResolvedValue(null);

    const result = await service.allocate(String(JOB_ID), ACTOR);

    expect(result.state).toBe('allocated');
  });

  it('job já em montagem não separa material de novo', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'assembling' }));

    await expect(service.allocate(String(JOB_ID), ACTOR)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('job inexistente é 404', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.allocate(String(JOB_ID), ACTOR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('ProductionService.transition', () => {
  it('inicia a montagem com CAS e grava a trilha', async () => {
    const { service, repo, transitions, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'allocated' }));

    await service.transition(String(JOB_ID), 'assembling', ACTOR);

    expect(repo.transition).toHaveBeenCalledWith(
      JOB_ID,
      ['allocated'],
      'assembling',
      0,
      expect.objectContaining({ startedAt: expect.any(Date) }),
    );
    expect(transitions.create).toHaveBeenCalledWith(
      expect.objectContaining({ aggregateType: 'assembly-job' }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'assembly.started' }),
      undefined,
    );
  });

  it('estado já alcançado não repete efeito', async () => {
    const { service, repo, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'ready' }));

    await service.transition(String(JOB_ID), 'ready', ACTOR);

    expect(repo.transition).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('transição impossível é recusada com os dois estados', async () => {
    const { service, repo } = build();
    (repo.transition as jest.Mock).mockResolvedValue(null);

    await expect(
      service.transition(String(JOB_ID), 'ready', ACTOR),
    ).rejects.toThrow('planned');
  });

  it('cancelar devolve o material separado', async () => {
    const { service, reservations, repo } = build();

    await service.transition(String(JOB_ID), 'cancelled', ACTOR, 'cliente desistiu');

    expect(reservations.releaseForOwner).toHaveBeenCalledWith(
      'assembly',
      String(JOB_ID),
    );
    expect(repo.releaseAllocations).toHaveBeenCalledWith(JOB_ID);
  });

  it('bloqueio guarda o motivo e a saída limpa', async () => {
    const { service, repo } = build();

    await service.transition(String(JOB_ID), 'blocked', ACTOR, 'faltou rosa');
    expect(repo.transition).toHaveBeenCalledWith(
      JOB_ID,
      ['planned', 'allocated', 'assembling'],
      'blocked',
      0,
      expect.objectContaining({ blockedReason: 'faltou rosa' }),
    );

    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'allocated' }));
    await service.transition(String(JOB_ID), 'assembling', ACTOR);
    expect(repo.transition).toHaveBeenLastCalledWith(
      JOB_ID,
      ['allocated'],
      'assembling',
      0,
      expect.objectContaining({ blockedReason: '' }),
    );
  });

  it('replay da mesma chave devolve o job sem repetir', async () => {
    const { service, repo, transitions } = build();
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      id: 'transition-1',
    });

    await service.transition(String(JOB_ID), 'blocked', ACTOR, 'x');

    expect(repo.transition).not.toHaveBeenCalled();
  });
});

describe('ProductionService.consume', () => {
  it('baixa o material separado, congela o custo e publica o consumo', async () => {
    const { service, repo, stock, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'assembling' }));

    const result = await service.consume(String(JOB_ID), ACTOR);

    expect(stock.consumeMaterial).toHaveBeenCalledWith(
      expect.objectContaining({
        quantity: 24,
        purpose: 'production',
        idempotencyKey: `assembly:${String(JOB_ID)}:consume:0`,
      }),
    );
    expect(repo.recordConsumption).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 24, expectedQuantity: 24, totalCost: 2400 }),
    );
    expect(repo.markAllocationConsumed).toHaveBeenCalled();
    expect(result.totalCost).toBe(2400);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'material.consumed' }),
    );
  });

  it('publica o yield comparando previsto e realizado', async () => {
    const { service, repo, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'assembling' }));

    await service.consume(String(JOB_ID), ACTOR);

    const event = (outbox.enqueue as jest.Mock).mock.calls
      .map(([value]) => value as { type: string; payload: Record<string, unknown> })
      .find((value) => value.type === 'assembly.yield-calculated');
    // Gastou 26 onde a receita previa 24: yield acima de 1 é desperdício.
    expect(event?.payload).toEqual(
      expect.objectContaining({
        expectedQuantity: 24,
        actualQuantity: 26,
        yieldRatio: 1.0833,
      }),
    );
  });

  it('replay do consumo não gasta o material duas vezes', async () => {
    const { service, repo, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'assembling' }));
    (repo.recordConsumption as jest.Mock).mockImplementation(
      (data: Record<string, unknown>) =>
        Promise.resolve({ consumption: data, created: false }),
    );

    const result = await service.consume(String(JOB_ID), ACTOR);

    expect(result.consumed).toBe(0);
    expect(outbox.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'material.consumed' }),
    );
  });

  it('job que ainda não começou não registra consumo', async () => {
    const { service, repo, stock } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'allocated' }));

    await expect(service.consume(String(JOB_ID), ACTOR)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(stock.consumeMaterial).not.toHaveBeenCalled();
  });

  it('lote insuficiente propaga o erro em vez de baixar pela metade', async () => {
    const { service, repo, stock } = build();
    (repo.findById as jest.Mock).mockResolvedValue(job({ state: 'assembling' }));
    (stock.consumeMaterial as jest.Mock).mockRejectedValue(
      new ConflictException('faltam 4'),
    );

    await expect(service.consume(String(JOB_ID), ACTOR)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.recordConsumption).not.toHaveBeenCalled();
  });
});

describe('ProductionService.recordWaste', () => {
  const WASTE = {
    inventoryItemId: ROSA,
    quantity: 3,
    reason: 'quebra' as const,
    idempotencyKey: 'perda-001',
  };

  it('baixa o material perdido com causa e custo', async () => {
    const { service, repo, stock, outbox } = build();

    const waste = await service.recordWaste(String(JOB_ID), WASTE, ACTOR);

    expect(stock.consumeMaterial).toHaveBeenCalledWith(
      expect.objectContaining({
        purpose: 'loss',
        idempotencyKey: `assembly:${String(JOB_ID)}:waste:perda-001`,
      }),
    );
    expect(waste).toMatchObject({ reason: 'quebra', totalCost: 2400 });
    expect(repo.recordWaste).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'user-1' }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'waste.recorded' }),
    );
  });

  it('replay da mesma perda não baixa de novo', async () => {
    const { service, repo, outbox } = build();
    (repo.recordWaste as jest.Mock).mockImplementation(
      (data: Record<string, unknown>) =>
        Promise.resolve({ waste: data, created: false }),
    );

    await service.recordWaste(String(JOB_ID), WASTE, ACTOR);

    expect(outbox.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'waste.recorded' }),
    );
  });

  it('perda em job inexistente é 404', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(
      service.recordWaste(String(JOB_ID), WASTE, ACTOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
