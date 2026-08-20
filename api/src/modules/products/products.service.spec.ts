import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PLAN_LIMITS } from '../tenants/plans';
import { TenantsService } from '../tenants/tenants.service';
import { ProductsService } from './products.service';
import { ProductAvailabilityService } from './product-availability.service';
import { ProductsRepository } from './products.repository';
import { CreateProductDto } from './dto/create-product.dto';
import { TransactionRunner } from 'src/common/transaction.runner';
import { OutboxRepository } from '../outbox/outbox.repository';
import { CategoriesRepository } from '../catalog/categories.repository';
import { CollectionsRepository } from '../catalog/collections.repository';
import { CollectionProductsRepository } from '../catalog/collection-products.repository';

/**
 * Testes de regra de negócio do ProductsService com um repositório fake
 * (sem MongoDB). Foco: validação de desconto e geração/colisão de slug.
 */
describe('ProductsService', () => {
  let service: ProductsService;
  let repo: jest.Mocked<ProductsRepository>;
  let outbox: jest.Mocked<OutboxRepository>;
  let categories: jest.Mocked<CategoriesRepository>;
  let collections: jest.Mocked<CollectionsRepository>;
  let collectionProducts: jest.Mocked<CollectionProductsRepository>;

  const baseDto: CreateProductDto = {
    name: 'Buquê Teste',
    shortDescription: 'Um buquê de teste lindo.',
    description: 'Descrição completa do buquê de teste.',
    category: 'buques',
    price: 10000,
    images: ['/img.png'],
    stock: 5,
    isActive: true,
    isFeatured: false,
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          // Loja no campo legado (padrão): a disponibilidade sai do próprio
          // produto, sem consulta nenhuma.
          provide: ProductAvailabilityService,
          useValue: {
            decorate: jest.fn().mockImplementation((items: unknown[]) =>
              Promise.resolve(items),
            ),
            decorateOne: jest.fn().mockImplementation((item: unknown) =>
              Promise.resolve(item),
            ),
          },
        },
        {
          provide: ProductsRepository,
          useValue: {
            findById: jest.fn(),
            findBySlug: jest.fn(),
            findByVariantSkus: jest.fn().mockResolvedValue(null),
            findAllPaginated: jest.fn().mockResolvedValue({ items: [], total: 0 }),
            create: jest.fn((data) =>
              Promise.resolve({ id: 'product-1', ...data }),
            ),
            update: jest.fn(),
            delete: jest.fn(),
            countAll: jest.fn().mockResolvedValue(0),
          },
        },
        {
          provide: TenantsService,
          useValue: {
            limitsFor: jest.fn().mockReturnValue(PLAN_LIMITS.pro),
          },
        },
        {
          provide: TransactionRunner,
          useValue: {
            run: jest
              .fn()
              .mockImplementation(
                (fn: (session?: undefined) => unknown) => fn(undefined),
              ),
          },
        },
        {
          provide: OutboxRepository,
          useValue: { enqueue: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: CategoriesRepository,
          useValue: {
            findBySlug: jest.fn().mockResolvedValue(null),
            findManyByIds: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: CollectionsRepository,
          useValue: { findBySlug: jest.fn().mockResolvedValue(null) },
        },
        {
          provide: CollectionProductsRepository,
          useValue: {
            findProductIds: jest.fn().mockResolvedValue([]),
            findCollectionIdsByProduct: jest.fn().mockResolvedValue([]),
            deleteByProduct: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(ProductsService);
    repo = moduleRef.get(ProductsRepository);
    outbox = moduleRef.get(OutboxRepository);
    categories = moduleRef.get(CategoriesRepository);
    collections = moduleRef.get(CollectionsRepository);
    collectionProducts = moduleRef.get(CollectionProductsRepository);
  });

  it('gera slug a partir do nome quando não informado', async () => {
    repo.findBySlug.mockResolvedValue(null);
    const created = (await service.create(baseDto)) as unknown as {
      slug: string;
    };
    expect(created.slug).toBe('buque-teste');
  });

  it('faz dual-read do slug legado e preserva ordem da collection visível', async () => {
    categories.findBySlug.mockResolvedValue({
      id: '507f1f77bcf86cd799439011',
      slug: 'buques',
      isActive: true,
    } as never);
    collections.findBySlug.mockResolvedValue({
      id: '507f1f77bcf86cd799439012',
      isVisibleNow: true,
    } as never);
    collectionProducts.findProductIds.mockResolvedValue([
      '507f1f77bcf86cd799439013',
      '507f1f77bcf86cd799439014',
    ]);

    await service.findAllPaginated({
      category: 'buques',
      collection: 'dia-das-maes',
    });

    expect(repo.findAllPaginated).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'buques',
        categoryId: '507f1f77bcf86cd799439011',
        orderedProductIds: [
          '507f1f77bcf86cd799439013',
          '507f1f77bcf86cd799439014',
        ],
      }),
      1,
      12,
    );
  });

  it('não retorna todos os produtos para categoria dinâmica inexistente', async () => {
    categories.findBySlug.mockResolvedValue(null);

    await service.findAllPaginated({ category: 'inexistente' });

    expect(repo.findAllPaginated).toHaveBeenCalledWith(
      expect.objectContaining({ noMatch: true }),
      1,
      12,
    );
  });

  it('rejeita preço promocional maior ou igual ao preço', async () => {
    repo.findBySlug.mockResolvedValue(null);
    await expect(
      service.create({ ...baseDto, discountPrice: 10000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa categoryIds inexistente ou de outro tenant', async () => {
    categories.findManyByIds.mockResolvedValue([]);
    await expect(
      service.create({
        ...baseDto,
        categoryIds: ['507f1f77bcf86cd799439011'],
      }),
    ).rejects.toThrow('outra loja');
  });

  it('rejeita slug duplicado', async () => {
    repo.findBySlug.mockResolvedValue({ id: 'x' } as never);
    await expect(service.create(baseDto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('lança NotFound ao buscar slug inexistente', async () => {
    repo.findBySlug.mockResolvedValue(null);
    await expect(service.findBySlug('nao-existe')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('gera identidade e defaults para variants novas e grava outbox', async () => {
    repo.findBySlug.mockResolvedValue(null);

    const created = (await service.create({
      ...baseDto,
      variants: [{ label: ' M ', price: 12000, sku: ' buq-m ' }],
    })) as unknown as { id: string; variants: Array<Record<string, unknown>> };

    expect(created.variants[0]).toMatchObject({
      label: 'M',
      price: 12000,
      sku: 'BUQ-M',
      isActive: true,
      inventoryPolicy: 'shared_product',
    });
    expect(created.variants[0].id).toMatch(/^var_[a-f0-9]{24}$/);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'catalog.variant.created',
        aggregateId: created.id,
        payload: expect.objectContaining({ sku: 'BUQ-M' }),
      }),
      undefined,
    );
  });

  it('preserva ID pelo label quando cliente legado atualiza sem enviá-lo', async () => {
    const current = {
      id: 'product-1',
      price: 10000,
      discountPrice: null,
      slug: 'buque-teste',
      images: ['/img.png'],
      variants: [
        {
          id: 'var_111111111111111111111111',
          label: 'M',
          price: 12000,
          isActive: true,
          inventoryPolicy: 'shared_product',
        },
      ],
    };
    repo.findById.mockResolvedValue(current as never);
    repo.update.mockImplementation(async (_id, data) => ({
      ...current,
      ...data,
    }) as never);

    const updated = await service.update('product-1', {
      variants: [{ label: 'M', price: 13000 }],
    });

    expect(updated.variants[0].id).toBe('var_111111111111111111111111');
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'catalog.variant.updated',
        payload: expect.objectContaining({ changedFields: ['price'] }),
      }),
      undefined,
    );
  });

  it('rejeita SKU repetido sem consultar o banco', async () => {
    repo.findBySlug.mockResolvedValue(null);
    await expect(
      service.create({
        ...baseDto,
        variants: [
          { label: 'M', price: 12000, sku: 'BUQ-1' },
          { label: 'G', price: 14000, sku: 'buq-1' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.findByVariantSkus).not.toHaveBeenCalled();
  });

  it('emite disabled quando uma variant ativa é desativada', async () => {
    const current = {
      id: 'product-1',
      price: 10000,
      discountPrice: null,
      slug: 'buque-teste',
      images: ['/img.png'],
      variants: [
        {
          id: 'var_222222222222222222222222',
          label: 'G',
          price: 14000,
          isActive: true,
          inventoryPolicy: 'shared_product',
        },
      ],
    };
    repo.findById.mockResolvedValue(current as never);
    repo.update.mockImplementation(async (_id, data) => ({
      ...current,
      ...data,
    }) as never);

    await service.update('product-1', {
      variants: [
        {
          id: 'var_222222222222222222222222',
          label: 'G',
          price: 14000,
          isActive: false,
        },
      ],
    });

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'catalog.variant.disabled' }),
      undefined,
    );
  });

  it('exclui produto e publica disabled para suas variants na mesma operação', async () => {
    repo.findById.mockResolvedValue({
      id: 'product-1',
      variants: [
        {
          id: 'var_333333333333333333333333',
          label: 'P',
          price: 9000,
          isActive: true,
          inventoryPolicy: 'shared_product',
        },
      ],
    } as never);
    repo.delete.mockResolvedValue(true);
    collectionProducts.findCollectionIdsByProduct.mockResolvedValue([
      '507f1f77bcf86cd799439099',
    ]);

    await service.remove('product-1');

    expect(repo.delete).toHaveBeenCalledWith('product-1', undefined);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'catalog.variant.disabled',
        aggregateId: 'product-1',
        payload: expect.objectContaining({
          variantId: 'var_333333333333333333333333',
          isActive: false,
        }),
      }),
      undefined,
    );
    expect(collectionProducts.deleteByProduct).toHaveBeenCalledWith(
      'product-1',
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'catalog.collection.membership-changed',
        aggregateId: '507f1f77bcf86cd799439099',
      }),
      undefined,
    );
  });
});
