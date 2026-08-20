import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { TenantsService } from '../tenants/tenants.service';
import { SubstitutionService } from './substitution.service';
import type { SubstitutionRepository } from './substitution.repository';
import type { SubstitutionProposalDocument } from './schemas/substitution-proposal.schema';

const PROPOSAL_ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const ORDER_ID = new Types.ObjectId('507f1f77bcf86cd799439022');
const ROSA = '507f1f77bcf86cd799439033';
const LIRIO = '507f1f77bcf86cd799439044';

const ACTOR: AuthenticatedUser = {
  sub: 'user-1',
  email: 'gerente@example.com',
  name: 'Gerente',
  role: 'gerente',
  tenantId: 'tenant-1',
};

function proposal(overrides: Record<string, unknown> = {}) {
  return {
    _id: PROPOSAL_ID,
    orderId: ORDER_ID,
    orderItemIndex: 0,
    originalInventoryItemId: new Types.ObjectId(ROSA),
    substituteInventoryItemId: new Types.ObjectId(LIRIO),
    quantity: 12,
    costDelta: 0,
    costDeltaPercent: 0,
    orderMode: 'ask_me',
    policyVersion: 1,
    state: 'proposed',
    consentTokenHash: createHash('sha256').update('token-valido').digest('hex'),
    expiresAt: new Date(Date.now() + 60_000),
    reason: 'rosa em falta',
    ...overrides,
  } as unknown as SubstitutionProposalDocument;
}

function build() {
  const repo = {
    currentPolicy: jest.fn().mockResolvedValue({
      version: 1,
      defaultMode: 'ask_me',
      preapprovedCostTolerancePercent: 10,
      consentWindowHours: 24,
    }),
    publishPolicy: jest.fn().mockResolvedValue({ version: 2 }),
    createProposal: jest
      .fn()
      .mockImplementation((data: Record<string, unknown>) =>
        Promise.resolve({ proposal: proposal(data), created: true }),
      ),
    findProposal: jest.fn().mockResolvedValue(proposal()),
    listByOrder: jest.fn().mockResolvedValue([]),
    listByState: jest.fn().mockResolvedValue([]),
    decide: jest
      .fn()
      .mockImplementation((_id, state: string) =>
        Promise.resolve(proposal({ state })),
      ),
    markApplied: jest.fn().mockResolvedValue(proposal({ state: 'applied' })),
    findExpired: jest.fn().mockResolvedValue([]),
  } as unknown as SubstitutionRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([]),
  } as unknown as TenantsService;
  const service = new SubstitutionService(repo, outbox, tenants);
  return { service, repo, outbox };
}

const INPUT = {
  orderId: String(ORDER_ID),
  orderItemIndex: 0,
  originalInventoryItemId: ROSA,
  substituteInventoryItemId: LIRIO,
  quantity: 12,
  costDelta: 0,
  itemValue: 10000,
  orderMode: 'ask_me' as const,
  reason: 'rosa em falta',
  idempotencyKey: 'proposta-1',
};

describe('SubstitutionService.propose', () => {
  it('pedido exato recusa qualquer proposta', async () => {
    const { service, repo } = build();

    await expect(
      service.propose({ ...INPUT, orderMode: 'exact' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.createProposal).not.toHaveBeenCalled();
  });

  it('ask_me sempre gera pergunta com token e prazo', async () => {
    const { service, repo, outbox } = build();

    const { proposal: created, consentToken } = await service.propose(INPUT);

    expect(consentToken).toEqual(expect.any(String));
    expect(created.state).toBe('proposed');
    expect(repo.createProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        state: 'proposed',
        expiresAt: expect.any(Date),
        policyVersion: 1,
      }),
    );
    // O banco guarda só o hash do token.
    const [data] = (repo.createProposal as jest.Mock).mock.calls[0] as [
      { consentTokenHash: string },
    ];
    expect(data.consentTokenHash).not.toBe(consentToken);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'substitution.proposed' }),
    );
  });

  it('pré-aprovado dentro do teto já nasce aprovado, sem token', async () => {
    const { service, repo, outbox } = build();

    const { proposal: created, consentToken } = await service.propose({
      ...INPUT,
      orderMode: 'preapproved',
      costDelta: 500,
    });

    expect(created.state).toBe('approved');
    expect(consentToken).toBeNull();
    expect(repo.createProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        state: 'approved',
        decidedBy: 'system',
        costDeltaPercent: 5,
        consentTokenHash: '',
      }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'substitution.approved' }),
    );
  });

  it('pré-aprovado acima do teto volta a exigir resposta', async () => {
    const { service, repo } = build();

    const { consentToken } = await service.propose({
      ...INPUT,
      orderMode: 'preapproved',
      costDelta: 2500,
    });

    expect(consentToken).toEqual(expect.any(String));
    expect(repo.createProposal).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'proposed', costDeltaPercent: 25 }),
    );
  });

  it('replay do mesmo comando não devolve token novo', async () => {
    const { service, repo } = build();
    (repo.createProposal as jest.Mock).mockResolvedValue({
      proposal: proposal(),
      created: false,
    });

    const { consentToken } = await service.propose(INPUT);

    expect(consentToken).toBeNull();
  });
});

describe('SubstitutionService.decideByToken', () => {
  it('aprova com o token correto e publica a decisão', async () => {
    const { service, repo, outbox } = build();

    const decided = await service.decideByToken(
      String(PROPOSAL_ID),
      'token-valido',
      true,
    );

    expect(decided.state).toBe('approved');
    expect(repo.decide).toHaveBeenCalledWith(
      PROPOSAL_ID,
      'approved',
      'customer',
      'rosa em falta',
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'substitution.approved' }),
    );
  });

  it('token errado é recusado sem dizer o que estava errado', async () => {
    const { service } = build();

    await expect(
      service.decideByToken(String(PROPOSAL_ID), 'token-chutado', true),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('proposta vencida expira em vez de aceitar resposta tardia', async () => {
    const { service, repo } = build();
    (repo.findProposal as jest.Mock).mockResolvedValue(
      proposal({ expiresAt: new Date(Date.now() - 1000) }),
    );

    await expect(
      service.decideByToken(String(PROPOSAL_ID), 'token-valido', true),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.decide).toHaveBeenCalledWith(
      PROPOSAL_ID,
      'expired',
      'system',
      'prazo de resposta encerrado',
    );
  });

  it('proposta já respondida não muda de decisão', async () => {
    const { service, repo } = build();
    (repo.findProposal as jest.Mock).mockResolvedValue(
      proposal({ state: 'approved' }),
    );

    await expect(
      service.decideByToken(String(PROPOSAL_ID), 'token-valido', false),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('SubstitutionService — decisão da loja e aplicação', () => {
  it('a loja não aprova no lugar de quem pediu para ser perguntado', async () => {
    const { service } = build();

    await expect(
      service.decideByOperator(String(PROPOSAL_ID), true, ACTOR, ''),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('a loja pode recusar em qualquer modo', async () => {
    const { service, repo } = build();

    await service.decideByOperator(String(PROPOSAL_ID), false, ACTOR, 'sem estoque');

    expect(repo.decide).toHaveBeenCalledWith(
      PROPOSAL_ID,
      'rejected',
      'gerente',
      'sem estoque',
    );
  });

  it('aplicar exige aprovação: proposta pendente é recusada', async () => {
    const { service, repo } = build();
    (repo.markApplied as jest.Mock).mockResolvedValue(null);

    await expect(service.markApplied(String(PROPOSAL_ID))).rejects.toThrow(
      'proposed',
    );
  });

  it('aplicação publica o fato', async () => {
    const { service, outbox } = build();

    await service.markApplied(String(PROPOSAL_ID));

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'substitution.applied' }),
    );
  });

  it('proposta inexistente é 404', async () => {
    const { service, repo } = build();
    (repo.findProposal as jest.Mock).mockResolvedValue(null);

    await expect(service.find(String(PROPOSAL_ID))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
