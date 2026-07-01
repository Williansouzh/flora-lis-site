import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Lista produtos paginados (filtros opcionais).' })
  async findAll(@Query() query: QueryProductDto) {
    return this.service.findAllPaginated(query);
  }

  @Get('manage')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Lista produtos para o painel (inclui custo). Com `page` retorna paginado.',
  })
  async findAllManaged(@Query() query: QueryProductDto) {
    if (query.page !== undefined) {
      return this.service.findAllManagedPaginated(query);
    }
    const products = await this.service.findAllManaged();
    return { products };
  }

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Busca um produto pelo slug.' })
  async findBySlug(@Param('slug') slug: string) {
    const product = await this.service.findBySlug(slug);
    return { product };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um produto (admin).' })
  async create(@Body() dto: CreateProductDto) {
    const product = await this.service.create(dto);
    return { product };
  }

  @Put(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um produto (admin).' })
  async update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    const product = await this.service.update(id, dto);
    return { product };
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove um produto (admin).' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
    return { success: true };
  }
}
