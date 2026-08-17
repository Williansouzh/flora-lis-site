import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ROLES_KEY } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import type { CatalogService } from './catalog.service';
import { CategoriesController } from './categories.controller';
import { CollectionsController } from './collections.controller';
import { ReplaceCollectionProductsDto } from './dto/catalog.dto';

describe('Catalog controllers', () => {
  const service = {} as CatalogService;

  it('restringe mutações aos papéis administrativos', () => {
    expect(
      Reflect.getMetadata(ROLES_KEY, CategoriesController.prototype.create),
    ).toEqual(ADMIN_ROLES);
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        CollectionsController.prototype.replaceProducts,
      ),
    ).toEqual(ADMIN_ROLES);
    expect(new CategoriesController(service)).toBeDefined();
    expect(new CollectionsController(service)).toBeDefined();
  });

  it('membership aceita lista vazia e rejeita ID inválido', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const metadata = {
      type: 'body' as const,
      metatype: ReplaceCollectionProductsDto,
    };
    await expect(pipe.transform({ productIds: [] }, metadata)).resolves.toEqual({
      productIds: [],
    });
    await expect(
      pipe.transform({ productIds: ['inválido'] }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

