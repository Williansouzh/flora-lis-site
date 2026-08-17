import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import {
  CreateInventoryItemDto,
  LinkVariantInventoryDto,
  QueryInventoryItemDto,
  UpdateInventoryItemDto,
} from './dto/inventory-item.dto';
import { InventoryService } from './inventory.service';

@ApiTags('inventory-items')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('inventory-items')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @Get()
  @ApiOperation({ summary: 'Lista itens de inventário da loja.' })
  findAll(@Query() query: QueryInventoryItemDto) {
    return this.service.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Cria um item de inventário.' })
  async create(@Body() dto: CreateInventoryItemDto) {
    const inventoryItem = await this.service.create(dto);
    return { inventoryItem };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza ou desativa um item de inventário.' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInventoryItemDto,
  ) {
    const inventoryItem = await this.service.update(id, dto);
    return { inventoryItem };
  }

  @Get('variants/:variantId/link')
  @ApiOperation({ summary: 'Consulta o vínculo de estoque de uma variant.' })
  async findVariantLink(@Param('variantId') variantId: string) {
    const variantInventoryLink = await this.service.findVariantLink(variantId);
    return { variantInventoryLink };
  }

  @Put('variants/:variantId/link')
  @ApiOperation({ summary: 'Vincula uma variant a um item finished_good.' })
  async linkVariant(
    @Param('variantId') variantId: string,
    @Body() dto: LinkVariantInventoryDto,
  ) {
    const variantInventoryLink = await this.service.linkVariant(
      variantId,
      dto.inventoryItemId,
    );
    return { variantInventoryLink };
  }
}

