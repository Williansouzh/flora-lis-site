import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { TenantsService } from '../tenants/tenants.service';
import { CustomQuotesService } from './custom-quotes.service';
import type { CustomQuotesRepository } from './custom-quotes.repository';
import type { CustomQuoteDocument } from './schemas/custom-quote.schema';

const QUOTE_ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const REQUEST_ID = new Types.ObjectId('507f1f77bcf86cd799439022');
const ORDER_ID = '507f1f77bcf86cd799439033';

function quote(overrides: Record<string, unknown> = {}) {
  return {
    _id: QUOTE_ID,
    requestId: REQUEST_ID,
    version: 1,
    lines: [{ description: 'Cesta grande', quantity: 1, unitPrice: 25000 }],
    total: 25000,
    state: 'published',
    validUntil: new Date(Date.now() + 60_000),
    responseTokenHash: createHash('sha256').update('token-valido').digest('hex'),
    convertedOrderId: null,
    ...overrides,
  } as unknown as CustomQuoteDocument;
}

function build() {
  const repo = {
    listByRequest: jest.fn().mockResolvedValue([quote()]),
    findById: jest.fn().mockResolvedValue(quote()),
    findByVersion: jest.fn().mockResolvedValue(quote()),
    nextVersion: jest.fn().mockResolvedValue(2),
    create: jest
      .fn()
      .mockImplementation((data: Record<string, unknown>) =>
        Promise.resolve(quote(data)),
      ),
    updateDraft: jest.fn().mockResolvedValue(quote({ state: 'draft' })),
    publish: jest.fn().mockResolvedValue(quote({ state: 'published' })),
    decide: jest
      .fn()
      .mockImplementation((_id, state: string) =>
        Promise.resolve(quote({ state })),
      ),
    convert: jest.fn().mockResolvedValue(
      quote({ state: 'converted', convertedOrderId: new Types.ObjectId(ORDER_ID) }),
    ),
    findExpired: jest.fn().mockResolvedValue([]),
  } as unknown as CustomQuotesRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([]),
  } as unknown as TenantsService;
  const service = new CustomQuotesService(repo, outbox, tenants);
  return { service, repo, outbox };
}

const LINES = [{ description: 'Cesta grande', quantity: 2, unitPrice: 25000 }];

describe('CustomQuotesService — versões', () => {
  it('cada revisão vira uma versão nova com o total calculado', async () => {
    const { service, repo } = build();

    await service.draft(String(REQUEST_ID), { lines: LINES });

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ version: 2, total: 50000, state: 'draft' }),
    );
  });

  it('orçamento sem item é recusado', async () => {
    const { service } = build();

    await expect(
      service.draft(String(REQUEST_ID), { lines: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('versão já enviada não é alterada: publique outra', async () => {
    const { service, repo } = build();
    (repo.updateDraft as jest.Mock).mockResolvedValue(null);

    await expect(
      service.updateDraft(String(QUOTE_ID), { lines: LINES }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('CustomQuotesService — envio e resposta', () => {
  it('publicar devolve o token uma única vez e guarda só o hash', async () => {
    const { service, repo, outbox } = build();

    const { responseToken } = await service.publish(String(QUOTE_ID));

    expect(responseToken).toEqual(expect.any(String));
    const [, hash] = (repo.publish as jest.Mock).mock.calls[0] as [
      unknown,
      string,
    ];
    expect(hash).not.toBe(responseToken);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'custom-quote.published' }),
    );
  });

  it('reenviar orçamento já publicado é recusado', async () => {
    const { service, repo } = build();
    (repo.publish as jest.Mock).mockResolvedValue(null);

    await expect(service.publish(String(QUOTE_ID))).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('cliente aceita com o token correto', async () => {
    const { service, repo, outbox } = build();

    const decided = await service.decideByToken(
      String(QUOTE_ID),
      'token-valido',
      true,
    );

    expect(decided.state).toBe('accepted');
    expect(repo.decide).toHaveBeenCalledWith(QUOTE_ID, 'accepted', '');
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'custom-quote.accepted' }),
    );
  });

  it('token errado é recusado', async () => {
    const { service } = build();

    await expect(
      service.decideByToken(String(QUOTE_ID), 'token-chutado', true),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('orçamento vencido expira em vez de aceitar resposta tardia', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(
      quote({ validUntil: new Date(Date.now() - 1000) }),
    );

    await expect(
      service.decideByToken(String(QUOTE_ID), 'token-valido', true),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.decide).toHaveBeenCalledWith(
      QUOTE_ID,
      'expired',
      'prazo de validade encerrado',
    );
  });

  it('orçamento já respondido não muda de resposta', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(quote({ state: 'accepted' }));

    await expect(
      service.decideByToken(String(QUOTE_ID), 'token-valido', false),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('CustomQuotesService — conversão', () => {
  it('converte o aceito e publica o fato', async () => {
    const { service, repo, outbox } = build();
    (repo.findById as jest.Mock).mockResolvedValue(quote({ state: 'accepted' }));

    const converted = await service.convert(String(QUOTE_ID), ORDER_ID);

    expect(converted.state).toBe('converted');
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'custom-quote.converted' }),
    );
  });

  it('o mesmo orçamento não vira duas vendas', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(
      quote({ state: 'converted', convertedOrderId: new Types.ObjectId(ORDER_ID) }),
    );
    (repo.convert as jest.Mock).mockResolvedValue(null);

    await expect(service.convert(String(QUOTE_ID), ORDER_ID)).rejects.toThrow(
      'já virou pedido',
    );
  });

  it('orçamento não aceito não é convertido', async () => {
    const { service, repo } = build();
    (repo.convert as jest.Mock).mockResolvedValue(null);

    await expect(service.convert(String(QUOTE_ID), ORDER_ID)).rejects.toThrow(
      'published',
    );
  });

  it('pedido inválido é recusado antes de tocar no orçamento', async () => {
    const { service, repo } = build();

    await expect(
      service.convert(String(QUOTE_ID), 'nao-e-id'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.convert).not.toHaveBeenCalled();
  });

  it('orçamento inexistente é 404', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.find(String(QUOTE_ID))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
