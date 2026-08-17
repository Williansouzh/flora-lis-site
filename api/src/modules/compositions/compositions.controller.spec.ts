import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ROLES_KEY } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CompositionsController } from './compositions.controller';
import type { CompositionsService } from './compositions.service';
import { CreateCompositionDto } from './dto/composition.dto';

describe('CompositionsController', () => {
  const service = {
    findAll: jest.fn(),
    findById: jest.fn(),
    findPublishedByVariant: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    publish: jest.fn(),
  };
  const controller = new CompositionsController(
    service as unknown as CompositionsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('restringe todas as rotas aos papéis administrativos', () => {
    expect(controller).toBeDefined();
    expect(Reflect.getMetadata(ROLES_KEY, CompositionsController)).toEqual(
      ADMIN_ROLES,
    );
  });

  it('DTO exige quantidade positiva e uma unidade conhecida', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const metadata = { type: 'body' as const, metatype: CreateCompositionDto };
    const valid = {
      variantId: 'var_111111111111111111111111',
      lines: [
        {
          inventoryItemId: '507f1f77bcf86cd799439011',
          quantity: 12,
          unit: 'stem',
        },
      ],
    };

    await expect(pipe.transform(valid, metadata)).resolves.toMatchObject(valid);
    await expect(
      pipe.transform(
        { ...valid, lines: [{ ...valid.lines[0], quantity: 0 }] },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      pipe.transform(
        { ...valid, lines: [{ ...valid.lines[0], unit: 'kg' }] },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
