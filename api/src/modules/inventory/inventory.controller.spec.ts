import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateInventoryItemDto } from './dto/inventory-item.dto';
import { InventoryController } from './inventory.controller';
import type { InventoryService } from './inventory.service';

describe('InventoryController', () => {
  const service = {
    findAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findVariantLink: jest.fn(),
    linkVariant: jest.fn(),
  };
  const controller = new InventoryController(
    service as unknown as InventoryService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('expõe o contrato de criação e vínculo por variant', async () => {
    const dto: CreateInventoryItemDto = {
      code: 'ROSA',
      name: 'Rosa vermelha',
      type: 'material',
      unit: 'stem',
    };
    service.create.mockResolvedValue({ id: 'item-1', ...dto });
    service.linkVariant.mockResolvedValue({ id: 'link-1' });

    await expect(controller.create(dto)).resolves.toEqual({
      inventoryItem: expect.objectContaining({ code: 'ROSA' }),
    });
    await expect(controller.linkVariant(
      'var_111111111111111111111111',
      { inventoryItemId: '507f1f77bcf86cd799439011' },
    )).resolves.toEqual({ variantInventoryLink: { id: 'link-1' } });
  });

  it('DTO aceita unidades do domínio e rejeita unidade arbitrária', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const metadata = { type: 'body' as const, metatype: CreateInventoryItemDto };
    const base = {
      code: 'ROSA',
      name: 'Rosa vermelha',
      type: 'material',
      unit: 'stem',
    };

    await expect(pipe.transform(base, metadata)).resolves.toMatchObject(base);
    await expect(
      pipe.transform({ ...base, unit: 'kg' }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

