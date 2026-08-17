import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CatalogService } from './catalog.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/catalog.dto';

@ApiTags('categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly service: CatalogService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Lista categorias ativas da loja.' })
  async findPublic() {
    return { categories: await this.service.findPublicCategories() };
  }

  @Get('manage')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista todas as categorias para gestão.' })
  async findAll() {
    return { categories: await this.service.findAllCategories() };
  }

  @Get(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  async findOne(@Param('id') id: string) {
    return { category: await this.service.findCategory(id) };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  async create(@Body() dto: CreateCategoryDto) {
    return { category: await this.service.createCategory(dto) };
  }

  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  async update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return { category: await this.service.updateCategory(id, dto) };
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  async remove(@Param('id') id: string) {
    await this.service.deleteCategory(id);
    return { success: true };
  }
}

