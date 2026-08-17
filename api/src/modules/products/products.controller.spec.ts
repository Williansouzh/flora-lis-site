import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductDto } from './dto/query-product.dto';

const productPayload: CreateProductDto = {
  name: 'Buquê Romance',
  shortDescription: 'Buquê de rosas selecionadas.',
  description: 'Buquê de rosas selecionadas e montado artesanalmente.',
  category: 'buques',
  price: 12000,
  images: ['/images/buque.jpg'],
  stock: 5,
  isActive: true,
  isFeatured: false,
  variants: [
    {
      id: 'var_a1b2c3d4e5f60718293a4b5c',
      sku: 'BUQ-ROM-M',
      label: 'M',
      price: 12000,
      isActive: true,
      inventoryPolicy: 'shared_product',
    },
  ],
};

describe('ProductsController — identidade de variantes', () => {
  const service = {
    create: jest.fn(),
    update: jest.fn(),
  };
  const controller = new ProductsController(
    service as unknown as ProductsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('mantém os novos campos no contrato de POST', async () => {
    service.create.mockResolvedValue({ id: 'product-1', ...productPayload });

    await expect(controller.create(productPayload)).resolves.toEqual({
      product: expect.objectContaining({ variants: productPayload.variants }),
    });
    expect(service.create).toHaveBeenCalledWith(productPayload);
  });

  it('mantém os novos campos no contrato de PUT', async () => {
    const variants = productPayload.variants;
    service.update.mockResolvedValue({ id: 'product-1', variants });

    await expect(
      controller.update('product-1', { variants }),
    ).resolves.toEqual({
      product: expect.objectContaining({ variants }),
    });
    expect(service.update).toHaveBeenCalledWith('product-1', { variants });
  });

  it('DTO aceita a política suportada e recusa política ainda não implementada', async () => {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const metadata = { type: 'body' as const, metatype: CreateProductDto };

    const accepted = await pipe.transform(productPayload, metadata);
    expect(accepted.variants?.[0]).toMatchObject(productPayload.variants![0]);

    await expect(
      pipe.transform(
        {
          ...productPayload,
          variants: [{
            ...productPayload.variants![0],
            inventoryPolicy: 'independent',
          }],
        },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('preserva slug legado e aceita filtros dinâmicos de catálogo', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const metadata = { type: 'query' as const, metatype: QueryProductDto };

    await expect(
      pipe.transform(
        { category: 'buques', collection: 'dia-das-maes' },
        metadata,
      ),
    ).resolves.toMatchObject({
      category: 'buques',
      collection: 'dia-das-maes',
    });
    await expect(
      pipe.transform({ category: 'Inválida' }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
