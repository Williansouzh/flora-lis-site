import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PLAN_LIMITS } from '../tenants/plans';
import { TenantsService } from '../tenants/tenants.service';
import { ProductsService } from './products.service';
import { ProductsRepository } from './products.repository';
import { CreateProductDto } from './dto/create-product.dto';

/**
 * Testes de regra de negócio do ProductsService com um repositório fake
 * (sem MongoDB). Foco: validação de desconto e geração/colisão de slug.
 */
describe('ProductsService', () => {
  let service: ProductsService;
  let repo: jest.Mocked<ProductsRepository>;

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
          provide: ProductsRepository,
          useValue: {
            findById: jest.fn(),
            findBySlug: jest.fn(),
            create: jest.fn((data) => Promise.resolve(data)),
            update: jest.fn(),
            countAll: jest.fn().mockResolvedValue(0),
          },
        },
        {
          provide: TenantsService,
          useValue: {
            limitsFor: jest.fn().mockReturnValue(PLAN_LIMITS.pro),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(ProductsService);
    repo = moduleRef.get(ProductsRepository);
  });

  it('gera slug a partir do nome quando não informado', async () => {
    repo.findBySlug.mockResolvedValue(null);
    const created = (await service.create(baseDto)) as unknown as {
      slug: string;
    };
    expect(created.slug).toBe('buque-teste');
  });

  it('rejeita preço promocional maior ou igual ao preço', async () => {
    repo.findBySlug.mockResolvedValue(null);
    await expect(
      service.create({ ...baseDto, discountPrice: 10000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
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
});
