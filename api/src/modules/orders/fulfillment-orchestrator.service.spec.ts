import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { FulfillmentService } from '../fulfillment/fulfillment.service';
import type { FulfillmentDocument } from '../fulfillment/schemas/fulfillment.schema';
import { FulfillmentOrchestratorService } from './fulfillment-orchestrator.service';
import type { OrderStatusService } from './order-status.service';

const ORDER_ID = new Types.ObjectId('507f1f77bcf86cd799439022');
const FULFILLMENT = {
  _id: new Types.ObjectId('507f1f77bcf86cd799439011'),
  orderId: ORDER_ID,
  method: 'entrega',
  state: 'out_for_delivery',
} as unknown as FulfillmentDocument;

const ACTOR: AuthenticatedUser = {
  sub: 'user-1',
  email: 'gerente@example.com',
  name: 'Gerente',
  role: 'gerente',
  tenantId: 'tenant-1',
};

function build() {
  const fulfillments = {
    transition: jest.fn().mockResolvedValue(FULFILLMENT),
    findById: jest.fn().mockResolvedValue(FULFILLMENT),
    listTasks: jest.fn().mockResolvedValue([]),
    list: jest.fn().mockResolvedValue([FULFILLMENT]),
  } as unknown as FulfillmentService;
  const orderStatus = {
    updateStatus: jest.fn().mockResolvedValue({}),
  } as unknown as OrderStatusService;
  const service = new FulfillmentOrchestratorService(
    fulfillments,
    orderStatus,
  );
  return { service, fulfillments, orderStatus };
}

const INPUT = {
  targetState: 'out_for_delivery' as const,
  idempotencyKey: 'dispatch-1',
};

describe('FulfillmentOrchestratorService', () => {
  it('despachar projeta o pedido para em_entrega', async () => {
    const { service, orderStatus } = build();

    await service.transition('507f1f77bcf86cd799439011', INPUT, ACTOR, '1.1.1.1');

    expect(orderStatus.updateStatus).toHaveBeenCalledWith(
      String(ORDER_ID),
      'em_entrega',
      ACTOR,
      '1.1.1.1',
    );
  });

  it('entregar projeta o pedido para entregue', async () => {
    const { service, orderStatus, fulfillments } = build();
    (fulfillments.transition as jest.Mock).mockResolvedValue({
      ...FULFILLMENT,
      state: 'delivered',
    });

    await service.transition(
      '507f1f77bcf86cd799439011',
      { ...INPUT, targetState: 'delivered', idempotencyKey: 'deliver-1' },
      ACTOR,
    );

    expect(orderStatus.updateStatus).toHaveBeenCalledWith(
      String(ORDER_ID),
      'entregue',
      ACTOR,
      undefined,
    );
  });

  it('agendar e falhar não mexem no estado do pedido', async () => {
    const { service, orderStatus } = build();

    await service.transition(
      '507f1f77bcf86cd799439011',
      { ...INPUT, targetState: 'scheduled', idempotencyKey: 'schedule-1' },
      ACTOR,
    );
    await service.transition(
      '507f1f77bcf86cd799439011',
      { ...INPUT, targetState: 'failed', idempotencyKey: 'fail-1', reason: 'x' },
      ACTOR,
    );

    expect(orderStatus.updateStatus).not.toHaveBeenCalled();
  });

  it('pedido que já avançou não desfaz a execução', async () => {
    const { service, orderStatus } = build();
    (orderStatus.updateStatus as jest.Mock).mockRejectedValue(
      new Error('transição inválida'),
    );

    await expect(
      service.transition('507f1f77bcf86cd799439011', INPUT, ACTOR),
    ).resolves.toBe(FULFILLMENT);
  });

  it('relatório traz execução e tarefas, e recusa id inexistente', async () => {
    const { service, fulfillments } = build();

    await expect(service.report('507f1f77bcf86cd799439011')).resolves.toEqual({
      fulfillment: FULFILLMENT,
      deliveryTasks: [],
    });

    (fulfillments.findById as jest.Mock).mockResolvedValue(null);
    await expect(service.report('507f1f77bcf86cd799439011')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
