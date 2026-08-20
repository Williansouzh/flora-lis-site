import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { CompositionsRepository } from '../compositions/compositions.repository';
import type { VariantInventoryLinksRepository } from '../inventory/variant-inventory-links.repository';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { StockBalanceService } from '../stock/stock-balance.service';
import { AvailabilityService } from './availability.service';
import type { AvailabilityRepository } from './availability.repository';

const ROSA = new Types.ObjectId('507f1f77bcf86cd799439011');
const VASO = new Types.ObjectId('507f1f77bcf86cd799439012');
const VARIANT_ID = 'var_a1b2c3d4e5f60718293a4b5c';
const DATE = '2030-05-12';

function build() {
  const compositions = {
    findTemplateByVariantId: jest.fn().mockResolvedValue({
      status: 'active',
      publishedVersionId: 'version-1',
    }),
    findVersionById: jest.fn().mockResolvedValue({
      id: 'version-1',
      state: 'published',
      lines: [
        {
          inventoryItemId: ROSA,
          quantity: 10,
          expectedWastePercent: 20,
          required: true,
          flexibleGroup: null,
        },
        {
          inventoryItemId: VASO,
          quantity: 1,
          expectedWastePercent: 0,
          required: true,
          flexibleGroup: null,
        },
      ],
    }),
  } as unknown as CompositionsRepository;
  const links = {
    findByVariantId: jest.fn().mockResolvedValue(null),
  } as unknown as VariantInventoryLinksRepository;
  const balances = {
    supplyFor: jest.fn().mockResolvedValue({ available: 100, usable: 100 }),
  } as unknown as StockBalanceService;
  const quotes = {
    create: jest
      .fn()
      .mockImplementation((data: Record<string, unknown>) =>
        Promise.resolve({ _id: 'quote-1', ...data }),
      ),
  } as unknown as AvailabilityRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const service = new AvailabilityService(
    compositions,
    links,
    balances,
    quotes,
    outbox,
  );
  return { service, compositions, links, balances, quotes, outbox };
}

const INPUT = { variantId: VARIANT_ID, quantity: 2, targetDate: DATE };

describe('AvailabilityService.quote', () => {
  it('avalia a receita publicada com a perda esperada embutida', async () => {
    const { service, quotes, balances } = build();

    const quote = await service.quote(INPUT);

    // 10 hastes + 20% de perda = 12 por unidade.
    expect(balances.supplyFor).toHaveBeenCalledWith(ROSA, expect.any(Date));
    expect(quote).toMatchObject({
      available: true,
      compositionVersionId: 'version-1',
      quantity: 2,
      targetDate: DATE,
    });
    expect(quotes.create).toHaveBeenCalledWith(
      expect.objectContaining({ expiresAt: expect.any(Date) }),
    );
  });

  it('consulta os lotes válidos para o fim do dia prometido', async () => {
    const { service, balances } = build();

    await service.quote(INPUT);

    const [, targetDate] = (balances.supplyFor as jest.Mock).mock.calls[0] as [
      Types.ObjectId,
      Date,
    ];
    expect(targetDate.toISOString()).toBe('2030-05-12T23:59:59.999Z');
  });

  it('variant simples usa o item vinculado, sem receita', async () => {
    const { service, compositions, links, quotes } = build();
    (compositions.findTemplateByVariantId as jest.Mock).mockResolvedValue(null);
    (links.findByVariantId as jest.Mock).mockResolvedValue({
      isActive: true,
      inventoryItemId: ROSA,
    });

    await service.quote(INPUT);

    expect(quotes.create).toHaveBeenCalledWith(
      expect.objectContaining({ compositionVersionId: null, available: true }),
    );
  });

  it('recusa quando não há receita publicada nem item vinculado', async () => {
    const { service, compositions } = build();
    (compositions.findTemplateByVariantId as jest.Mock).mockResolvedValue(null);

    await expect(service.quote(INPUT)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('composição ativa sem versão publicada é erro explícito', async () => {
    const { service, compositions } = build();
    (compositions.findVersionById as jest.Mock).mockResolvedValue({
      state: 'draft',
    });

    await expect(service.quote(INPUT)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('indisponibilidade publica evento de diagnóstico', async () => {
    const { service, balances, outbox } = build();
    (balances.supplyFor as jest.Mock).mockResolvedValue({
      available: 5,
      usable: 5,
    });

    const quote = await service.quote(INPUT);

    expect(quote.available).toBe(false);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'availability.quote.failed',
        payload: expect.objectContaining({ maxQuantity: 0 }),
      }),
    );
  });

  it('cotação bem-sucedida não vira evento', async () => {
    const { service, outbox } = build();

    await service.quote(INPUT);

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('recusa data fora do formato de calendário', async () => {
    const { service } = build();

    await expect(
      service.quote({ ...INPUT, targetDate: '12/05/2030' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
