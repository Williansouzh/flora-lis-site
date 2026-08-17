import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { ProductsRepository } from '../products/products.repository';
import { CompositionsRepository } from './compositions.repository';
import { CompositionsService } from './compositions.service';

const TEMPLATE_ID = '507f1f77bcf86cd799439021';
const DRAFT_ID = '507f1f77bcf86cd799439022';
const PUBLISHED_ID = '507f1f77bcf86cd799439023';
const NEXT_DRAFT_ID = '507f1f77bcf86cd799439024';
const ITEM_ID = '507f1f77bcf86cd799439011';
const PRODUCT_ID = '507f1f77bcf86cd799439012';
const VARIANT_ID = 'var_111111111111111111111111';

function template(overrides: Record<string, unknown> = {}) {
  return {
    _id: new Types.ObjectId(TEMPLATE_ID),
    id: TEMPLATE_ID,
    productId: new Types.ObjectId(PRODUCT_ID),
    variantId: VARIANT_ID,
    status: 'active',
    revision: 1,
    draftVersionId: new Types.ObjectId(DRAFT_ID),
    publishedVersionId: null,
    ...overrides,
  };
}

function draft(overrides: Record<string, unknown> = {}) {
  return {
    _id: new Types.ObjectId(DRAFT_ID),
    id: DRAFT_ID,
    templateId: new Types.ObjectId(TEMPLATE_ID),
    version: 1,
    state: 'draft',
    publishedAt: null,
    lines: [
      {
        inventoryItemId: new Types.ObjectId(ITEM_ID),
        quantity: 12,
        unit: 'stem',
        expectedWastePercent: 5,
        required: true,
        flexibleGroup: null,
      },
    ],
    ...overrides,
  };
}

function setup() {
  const compositions = {
    findAllPaginated: jest.fn(),
    findTemplateById: jest.fn(),
    findTemplateByVariantId: jest.fn(),
    findVersionById: jest.fn(),
    createTemplate: jest.fn(),
    createVersion: jest.fn(),
    setInitialDraft: jest.fn(),
    claimRevision: jest.fn(),
    replaceDraftLines: jest.fn(),
    publishDraft: jest.fn(),
    advanceVersions: jest.fn(),
    archive: jest.fn(),
  };
  const inventoryItems = { findManyByIds: jest.fn() };
  const products = {
    findByVariantId: jest.fn(),
    setVariantProductionPolicy: jest.fn(),
  };
  const tx = {
    run: jest.fn().mockImplementation(
      (fn: (session?: undefined) => unknown) => fn(undefined),
    ),
  };
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) };
  const service = new CompositionsService(
    compositions as unknown as CompositionsRepository,
    inventoryItems as unknown as InventoryItemsRepository,
    products as unknown as ProductsRepository,
    tx as unknown as TransactionRunner,
    outbox as unknown as OutboxRepository,
  );
  return { service, compositions, inventoryItems, products, tx, outbox };
}

function validReferences(setupResult: ReturnType<typeof setup>) {
  setupResult.products.findByVariantId.mockResolvedValue({
    id: PRODUCT_ID,
    variants: [{ id: VARIANT_ID, isActive: true }],
  });
  setupResult.compositions.findTemplateByVariantId.mockResolvedValue(null);
  setupResult.inventoryItems.findManyByIds.mockResolvedValue([
    {
      id: ITEM_ID,
      name: 'Rosa',
      type: 'material',
      unit: 'stem',
      isActive: true,
    },
  ]);
}

describe('CompositionsService', () => {
  it('cria template e primeira versão draft com outbox', async () => {
    const ctx = setup();
    validReferences(ctx);
    ctx.compositions.createTemplate.mockResolvedValue(template());
    ctx.compositions.createVersion.mockResolvedValue(draft());
    ctx.compositions.setInitialDraft.mockResolvedValue(template());

    const result = await ctx.service.create({
      variantId: VARIANT_ID,
      lines: [{ inventoryItemId: ITEM_ID, quantity: 12, unit: 'stem' }],
    });

    expect(result.draftVersion.lines[0]).toMatchObject({ quantity: 12 });
    expect(ctx.compositions.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({ version: 1, state: 'draft' }),
      undefined,
    );
    expect(ctx.outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'composition.created' }),
      undefined,
    );
  });

  it('recusa referência de outra loja, item pronto e conversão implícita', async () => {
    const ctx = setup();
    validReferences(ctx);
    const dto = {
      variantId: VARIANT_ID,
      lines: [{ inventoryItemId: ITEM_ID, quantity: 1, unit: 'stem' as const }],
    };

    ctx.inventoryItems.findManyByIds.mockResolvedValue([]);
    await expect(ctx.service.create(dto)).rejects.toThrow('outra loja');

    ctx.inventoryItems.findManyByIds.mockResolvedValue([
      {
        id: ITEM_ID,
        name: 'Buquê pronto',
        type: 'finished_good',
        unit: 'stem',
        isActive: true,
      },
    ]);
    await expect(ctx.service.create(dto)).rejects.toThrow(
      'composições aninhadas não são suportadas',
    );

    ctx.inventoryItems.findManyByIds.mockResolvedValue([
      {
        id: ITEM_ID,
        name: 'Fita',
        type: 'material',
        unit: 'meter',
        isActive: true,
      },
    ]);
    await expect(ctx.service.create(dto)).rejects.toThrow(
      'conversão implícita não é permitida',
    );
  });

  it('recusa revisão concorrente e não altera o draft', async () => {
    const ctx = setup();
    ctx.compositions.findTemplateById.mockResolvedValue(template());
    ctx.inventoryItems.findManyByIds.mockResolvedValue([
      {
        id: ITEM_ID,
        name: 'Rosa',
        type: 'material',
        unit: 'stem',
        isActive: true,
      },
    ]);
    ctx.compositions.claimRevision.mockResolvedValue(null);

    await expect(
      ctx.service.update(TEMPLATE_ID, {
        expectedRevision: 1,
        lines: [{ inventoryItemId: ITEM_ID, quantity: 10, unit: 'stem' }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(ctx.compositions.replaceDraftLines).not.toHaveBeenCalled();
  });

  it('não permite editar uma versão que deixou de ser draft', async () => {
    const ctx = setup();
    ctx.compositions.findTemplateById.mockResolvedValue(template());
    ctx.inventoryItems.findManyByIds.mockResolvedValue([
      {
        id: ITEM_ID,
        name: 'Rosa',
        type: 'material',
        unit: 'stem',
        isActive: true,
      },
    ]);
    ctx.compositions.claimRevision.mockResolvedValue(template({ revision: 2 }));
    ctx.compositions.replaceDraftLines.mockResolvedValue(null);

    await expect(
      ctx.service.update(TEMPLATE_ID, {
        expectedRevision: 1,
        lines: [{ inventoryItemId: ITEM_ID, quantity: 10, unit: 'stem' }],
      }),
    ).rejects.toThrow('versão publicada não pode ser editada');
  });

  it('publica snapshot, abre próximo draft e ativa produção por composição', async () => {
    const ctx = setup();
    validReferences(ctx);
    const currentDraft = draft();
    const published = draft({
      id: PUBLISHED_ID,
      _id: new Types.ObjectId(PUBLISHED_ID),
      state: 'published',
      publishedAt: new Date(),
    });
    const nextDraft = draft({
      id: NEXT_DRAFT_ID,
      _id: new Types.ObjectId(NEXT_DRAFT_ID),
      version: 2,
    });
    ctx.compositions.findTemplateById.mockResolvedValue(template());
    ctx.compositions.findVersionById.mockResolvedValue(currentDraft);
    ctx.compositions.claimRevision.mockResolvedValue(template({ revision: 2 }));
    ctx.compositions.publishDraft.mockResolvedValue(published);
    ctx.compositions.createVersion.mockResolvedValue(nextDraft);
    ctx.compositions.advanceVersions.mockResolvedValue(
      template({
        revision: 2,
        draftVersionId: new Types.ObjectId(NEXT_DRAFT_ID),
        publishedVersionId: new Types.ObjectId(PUBLISHED_ID),
      }),
    );
    ctx.products.setVariantProductionPolicy.mockResolvedValue({ id: PRODUCT_ID });

    const result = await ctx.service.publish(TEMPLATE_ID, 1);

    expect(result.publishedVersion.state).toBe('published');
    expect(ctx.compositions.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({ version: 2, state: 'draft' }),
      undefined,
    );
    expect(ctx.products.setVariantProductionPolicy).toHaveBeenCalledWith(
      VARIANT_ID,
      'composition',
      undefined,
    );
    expect(ctx.outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'composition.version.published' }),
      undefined,
    );
  });

  it('arquiva separadamente e restaura política finished_good', async () => {
    const ctx = setup();
    ctx.compositions.findTemplateById.mockResolvedValue(template());
    ctx.compositions.claimRevision.mockResolvedValue(template({ revision: 2 }));
    ctx.compositions.archive.mockResolvedValue(
      template({ revision: 2, status: 'archived' }),
    );
    ctx.products.setVariantProductionPolicy.mockResolvedValue({ id: PRODUCT_ID });

    await ctx.service.update(TEMPLATE_ID, {
      expectedRevision: 1,
      archive: true,
    });

    expect(ctx.products.setVariantProductionPolicy).toHaveBeenCalledWith(
      VARIANT_ID,
      'finished_good',
      undefined,
    );
    expect(ctx.outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'composition.archived' }),
      undefined,
    );
  });

  it('recusa arquivar e editar linhas na mesma operação', async () => {
    const { service } = setup();
    await expect(
      service.update(TEMPLATE_ID, {
        expectedRevision: 1,
        archive: true,
        lines: [{ inventoryItemId: ITEM_ID, quantity: 1, unit: 'stem' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
