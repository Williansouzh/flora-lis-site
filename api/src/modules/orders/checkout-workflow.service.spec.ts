import type { OutboxRepository } from '../outbox/outbox.repository';
import { CheckoutWorkflowService } from './checkout-workflow.service';
import type { CheckoutAttemptDocument } from './schemas/checkout-attempt.schema';

const ATTEMPT = {
  _id: 'attempt-1',
  strict: false,
  itemCount: 2,
  completedSteps: [],
  failedStep: null,
  orderId: null,
  lastError: '',
} as unknown as CheckoutAttemptDocument;

function build() {
  const chain = { exec: jest.fn().mockResolvedValue(ATTEMPT) };
  const model = {
    create: jest.fn().mockResolvedValue([ATTEMPT]),
    updateOne: jest.fn().mockReturnValue(chain),
    findOneAndUpdate: jest.fn().mockReturnValue(chain),
  };
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const service = new CheckoutWorkflowService(model as never, outbox);
  return { service, model, outbox, chain };
}

describe('CheckoutWorkflowService', () => {
  it('abre a tentativa e publica o início', async () => {
    const { service, outbox } = build();

    await expect(
      service.start({ idempotencyKey: 'key-1', strict: true, itemCount: 2 }),
    ).resolves.toBe(ATTEMPT);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'checkout.started' }),
    );
  });

  it('marca passo, conclusão e falha com o pedido e o motivo', async () => {
    const { service, model, outbox } = build();

    await service.step(ATTEMPT, 'reserve');
    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: 'attempt-1' },
      { $addToSet: { completedSteps: 'reserve' } },
    );

    await service.complete(ATTEMPT, 'order-1');
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'attempt-1', state: 'started' },
      { $set: { state: 'completed', orderId: 'order-1' } },
      { new: true },
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'checkout.completed' }),
    );

    await service.fail(ATTEMPT, 'payment', new Error('gateway fora'));
    expect(model.findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: 'attempt-1', state: 'started' },
      {
        $set: {
          state: 'failed',
          failedStep: 'payment',
          lastError: 'gateway fora',
        },
      },
      { new: true },
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'checkout.failed' }),
    );
  });

  it('não vaza e-mail nem token na mensagem de falha', async () => {
    const { service, model } = build();

    await service.fail(
      ATTEMPT,
      'validate',
      new Error('Bearer abc123 recusou ana@example.com'),
    );

    const [, update] = (model.findOneAndUpdate as jest.Mock).mock.calls[0] as [
      unknown,
      { $set: { lastError: string } },
    ];
    expect(update.$set.lastError).toBe('Bearer [redacted] recusou [email]');
  });

  it('sem tentativa aberta, os passos são silenciosos', async () => {
    const { service, model, outbox } = build();

    await service.step(null, 'quote');
    await service.complete(null, 'order-1');
    await service.fail(null, 'quote', new Error('x'));

    expect(model.updateOne).not.toHaveBeenCalled();
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('falha ao registrar a trilha nunca derruba o checkout', async () => {
    const { service, model } = build();
    (model.create as jest.Mock).mockRejectedValue(new Error('mongo fora'));

    await expect(
      service.start({ idempotencyKey: 'key-1', strict: false, itemCount: 1 }),
    ).resolves.toBeNull();
  });

  it('tentativa já encerrada não publica evento de novo', async () => {
    const { service, chain, outbox } = build();
    chain.exec.mockResolvedValue(null);

    await service.complete(ATTEMPT, 'order-1');
    await service.fail(ATTEMPT, 'persist', new Error('x'));

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});
