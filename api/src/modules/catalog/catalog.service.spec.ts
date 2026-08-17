import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { ProductsRepository } from '../products/products.repository';
import { CatalogService } from './catalog.service';
import type { CategoriesRepository } from './categories.repository';
import type { CollectionProductsRepository } from './collection-products.repository';
import type { CollectionsRepository } from './collections.repository';

function setup() {
  const categories = {
    findAll: jest.fn(),
    findById: jest.fn(),
    findBySlug: jest.fn(),
    findManyByIds: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const collections = {
    findAll: jest.fn(),
    findById: jest.fn(),
    findBySlug: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const memberships = {
    findProductIds: jest.fn(),
    replace: jest.fn(),
    deleteByCollection: jest.fn(),
  };
  const products = {
    countByCategory: jest.fn(),
    findExistingIds: jest.fn(),
    findManyByIds: jest.fn(),
  };
  const tx = {
    run: jest.fn().mockImplementation(
      (fn: (session?: undefined) => unknown) => fn(undefined),
    ),
  };
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) };
  const service = new CatalogService(
    categories as unknown as CategoriesRepository,
    collections as unknown as CollectionsRepository,
    memberships as unknown as CollectionProductsRepository,
    products as unknown as ProductsRepository,
    tx as unknown as TransactionRunner,
    outbox as unknown as OutboxRepository,
  );
  return { service, categories, collections, memberships, products, outbox };
}

function category(overrides: Record<string, unknown> = {}) {
  return {
    id: '507f1f77bcf86cd799439011',
    name: 'Buquês',
    slug: 'buques',
    description: '',
    isActive: true,
    ...overrides,
  };
}

function collection(overrides: Record<string, unknown> = {}) {
  return {
    id: '507f1f77bcf86cd799439012',
    name: 'Dia das Mães',
    slug: 'dia-das-maes',
    description: '',
    isActive: true,
    startsAt: null,
    endsAt: null,
    isVisibleNow: true,
    ...overrides,
  };
}

describe('CatalogService', () => {
  it('cria categoria com slug normalizado e evento transacional', async () => {
    const { service, categories, outbox } = setup();
    categories.create.mockResolvedValue(category());

    await service.createCategory({ name: ' Buquês ' });

    expect(categories.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Buquês', slug: 'buques', isActive: true }),
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'catalog.category.created' }),
      undefined,
    );
  });

  it('não remove categoria que ainda possui Product', async () => {
    const { service, categories, products } = setup();
    categories.findById.mockResolvedValue(category());
    products.countByCategory.mockResolvedValue(2);

    await expect(
      service.deleteCategory('507f1f77bcf86cd799439011'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(categories.delete).not.toHaveBeenCalled();
  });

  it('recusa janela invertida de collection', async () => {
    const { service } = setup();
    await expect(
      service.createCollection({
        name: 'Natal',
        startsAt: '2026-12-26T00:00:00.000Z',
        endsAt: '2026-12-25T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('não expõe collection fora da janela pública', async () => {
    const { service, collections } = setup();
    collections.findBySlug.mockResolvedValue(
      collection({ isVisibleNow: false }),
    );

    await expect(service.findPublicCollection('natal')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('preserva a ordem recebida ao substituir membership', async () => {
    const { service, collections, memberships, products, outbox } = setup();
    const productIds = [
      '507f1f77bcf86cd799439021',
      '507f1f77bcf86cd799439022',
    ];
    collections.findById.mockResolvedValue(collection());
    memberships.findProductIds.mockResolvedValue([]);
    products.findExistingIds.mockResolvedValue(productIds);

    await service.replaceCollectionProducts(
      '507f1f77bcf86cd799439012',
      productIds,
    );

    expect(memberships.replace).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439012',
      productIds,
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'catalog.collection.membership-changed',
        payload: expect.objectContaining({ productIds }),
      }),
      undefined,
    );
  });

  it('recusa produto inexistente ou de outro tenant na membership', async () => {
    const { service, collections, memberships, products } = setup();
    collections.findById.mockResolvedValue(collection());
    memberships.findProductIds.mockResolvedValue([]);
    products.findExistingIds.mockResolvedValue([]);

    await expect(
      service.replaceCollectionProducts('507f1f77bcf86cd799439012', [
        '507f1f77bcf86cd799439021',
      ]),
    ).rejects.toThrow('outra loja');
  });
});

