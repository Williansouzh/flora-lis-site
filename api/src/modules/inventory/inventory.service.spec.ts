import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { ProductsRepository } from '../products/products.repository';
import type { InventoryItemsRepository } from './inventory-items.repository';
import { InventoryService } from './inventory.service';
import type { VariantInventoryLinksRepository } from './variant-inventory-links.repository';

function setup() {
  const items = {
    findAllPaginated: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn().mockResolvedValue(null),
    create: jest.fn(),
    update: jest.fn(),
  };
  const links = {
    findByVariantId: jest.fn(),
    countActiveByInventoryItem: jest.fn().mockResolvedValue(0),
    upsertForVariant: jest.fn(),
  };
  const products = { findByVariantId: jest.fn() };
  const tx = {
    run: jest.fn().mockImplementation(
      (fn: (session?: undefined) => unknown) => fn(undefined),
    ),
  };
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) };
  const service = new InventoryService(
    items as unknown as InventoryItemsRepository,
    links as unknown as VariantInventoryLinksRepository,
    products as unknown as ProductsRepository,
    tx as unknown as TransactionRunner,
    outbox as unknown as OutboxRepository,
  );
  return { service, items, links, products, tx, outbox };
}

function item(overrides: Record<string, unknown> = {}) {
  return {
    id: '507f1f77bcf86cd799439011',
    code: 'ROSA',
    name: 'Rosa vermelha',
    type: 'material',
    unit: 'stem',
    lotTracked: true,
    defaultShelfLifeDays: 7,
    isActive: true,
    ...overrides,
  };
}

describe('InventoryService', () => {
  it('normaliza código, aplica defaults e publica criação na outbox', async () => {
    const { service, items, outbox } = setup();
    items.create.mockImplementation(async (data) => item(data));

    const created = await service.create({
      code: ' rosa-vermelha ',
      name: ' Rosa vermelha ',
      type: 'material',
      unit: 'stem',
    });

    expect(created).toMatchObject({
      code: 'ROSA-VERMELHA',
      name: 'Rosa vermelha',
      lotTracked: true,
      defaultShelfLifeDays: null,
      isActive: true,
    });
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'inventory.item.created',
        aggregateId: '507f1f77bcf86cd799439011',
      }),
      undefined,
    );
  });

  it('recusa vida útil padrão sem controle de lote', async () => {
    const { service, items } = setup();

    await expect(service.create({
      code: 'FITA',
      name: 'Fita cetim',
      type: 'material',
      unit: 'meter',
      lotTracked: false,
      defaultShelfLifeDays: 30,
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(items.create).not.toHaveBeenCalled();
  });

  it('recusa código já usado no tenant', async () => {
    const { service, items } = setup();
    items.findByCode.mockResolvedValue(item());

    await expect(service.create({
      code: 'rosa',
      name: 'Outra rosa',
      type: 'material',
      unit: 'stem',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('bloqueia desativação quando há vínculo ativo', async () => {
    const { service, items, links } = setup();
    items.findById.mockResolvedValue(item({ type: 'finished_good', unit: 'unit' }));
    links.countActiveByInventoryItem.mockResolvedValue(1);

    await expect(
      service.update('507f1f77bcf86cd799439011', { isActive: false }),
    ).rejects.toThrow('variants ativas');
    expect(items.update).not.toHaveBeenCalled();
  });

  it('desativa item sem vínculos e publica o evento específico', async () => {
    const { service, items, outbox } = setup();
    const current = item();
    items.findById.mockResolvedValue(current);
    items.update.mockImplementation(async (_id, data) => ({ ...current, ...data }));

    const updated = await service.update(
      '507f1f77bcf86cd799439011',
      { isActive: false },
    );

    expect(updated.isActive).toBe(false);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'inventory.item.disabled',
        payload: expect.objectContaining({ changedFields: ['isActive'] }),
      }),
      undefined,
    );
  });

  it('vincula variant somente a finished_good ativo e publica evento', async () => {
    const { service, items, links, products, outbox } = setup();
    products.findByVariantId.mockResolvedValue({ id: 'product-1' });
    items.findById.mockResolvedValue(item({
      type: 'finished_good',
      unit: 'unit',
    }));
    links.findByVariantId.mockResolvedValue(null);
    links.upsertForVariant.mockResolvedValue({
      id: 'link-1',
      variantId: 'var_111111111111111111111111',
      inventoryItemId: '507f1f77bcf86cd799439011',
      isActive: true,
    });

    await service.linkVariant(
      'var_111111111111111111111111',
      '507f1f77bcf86cd799439011',
    );

    expect(links.upsertForVariant).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 'product-1',
        variantId: 'var_111111111111111111111111',
        inventoryItemId: '507f1f77bcf86cd799439011',
      }),
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'catalog.variant.inventory-linked' }),
      undefined,
    );
  });

  it('não republica vínculo idempotente e recusa material direto', async () => {
    const { service, items, links, products, outbox } = setup();
    products.findByVariantId.mockResolvedValue({ id: 'product-1' });
    items.findById.mockResolvedValue(item({
      type: 'finished_good',
      unit: 'unit',
    }));
    const existing = {
      variantId: 'var_111111111111111111111111',
      inventoryItemId: '507f1f77bcf86cd799439011',
      isActive: true,
    };
    links.findByVariantId.mockResolvedValue(existing);

    await expect(service.linkVariant(
      existing.variantId,
      '507f1f77bcf86cd799439011',
    )).resolves.toBe(existing);
    expect(links.upsertForVariant).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();

    items.findById.mockResolvedValue(item({ type: 'material' }));
    await expect(service.linkVariant(
      existing.variantId,
      '507f1f77bcf86cd799439011',
    )).rejects.toBeInstanceOf(BadRequestException);
  });

  it('retorna not found para variant ou item inexistente', async () => {
    const { service, products } = setup();
    products.findByVariantId.mockResolvedValue(null);

    await expect(service.linkVariant(
      'var_111111111111111111111111',
      '507f1f77bcf86cd799439011',
    )).rejects.toBeInstanceOf(NotFoundException);
  });
});

