import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CatalogService } from './catalog.service';
import {
  CreateCollectionDto,
  ReplaceCollectionProductsDto,
  UpdateCollectionDto,
} from './dto/catalog.dto';

@ApiTags('collections')
@Controller('collections')
export class CollectionsController {
  constructor(private readonly service: CatalogService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Lista coleções visíveis no momento.' })
  async findPublic() {
    return { collections: await this.service.findPublicCollections() };
  }

  @Get('slug/:slug')
  @Public()
  @ApiOperation({ summary: 'Obtém coleção pública com produtos ordenados.' })
  findPublicBySlug(@Param('slug') slug: string) {
    return this.service.findPublicCollection(slug);
  }

  @Get('manage')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  async findAll() {
    return { collections: await this.service.findAllCollections() };
  }

  @Get(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  findOne(@Param('id') id: string) {
    return this.service.findCollection(id);
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  async create(@Body() dto: CreateCollectionDto) {
    return { collection: await this.service.createCollection(dto) };
  }

  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  async update(@Param('id') id: string, @Body() dto: UpdateCollectionDto) {
    return { collection: await this.service.updateCollection(id, dto) };
  }

  @Put(':id/products')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  replaceProducts(
    @Param('id') id: string,
    @Body() dto: ReplaceCollectionProductsDto,
  ) {
    return this.service.replaceCollectionProducts(id, dto.productIds);
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  async remove(@Param('id') id: string) {
    await this.service.deleteCollection(id);
    return { success: true };
  }
}

