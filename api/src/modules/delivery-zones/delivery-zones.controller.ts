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
import { DeliveryZonesService } from './delivery-zones.service';
import {
  CreateDeliveryZoneDto,
  UpdateDeliveryZoneDto,
} from './dto/delivery-zone.dto';

@ApiTags('delivery-zones')
@Controller('delivery-zones')
export class DeliveryZonesController {
  constructor(private readonly service: DeliveryZonesService) {}

  /** Cotação pública de frete usada pelo checkout ao preencher o CEP. */
  @Get('quote')
  @Public()
  @ApiOperation({ summary: 'Cota o frete para um CEP.' })
  quote(@Query('cep') cep: string) {
    return this.service.quote(cep ?? '');
  }

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista as zonas de entrega (admin).' })
  async findAll() {
    const zones = await this.service.findAll();
    return { zones };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria uma zona de entrega.' })
  create(@Body() dto: CreateDeliveryZoneDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza uma zona de entrega.' })
  update(@Param('id') id: string, @Body() dto: UpdateDeliveryZoneDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove uma zona de entrega.' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }
}
