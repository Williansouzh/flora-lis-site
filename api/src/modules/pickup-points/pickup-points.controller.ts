import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { PickupPointsService } from './pickup-points.service';
import {
  CreatePickupPointDto,
  UpdatePickupPointDto,
} from './dto/pickup-point.dto';

@ApiTags('pickup-points')
@Controller('pickup-points')
export class PickupPointsController {
  constructor(private readonly service: PickupPointsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Lista pontos de retirada ativos (checkout).' })
  async findActive() {
    const points = await this.service.findAll(true);
    return { pickupPoints: points };
  }

  @Get('manage')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista todos os pontos de retirada (admin).' })
  async findAll() {
    const points = await this.service.findAll(false);
    return { pickupPoints: points };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um ponto de retirada (admin).' })
  async create(@Body() dto: CreatePickupPointDto) {
    const point = await this.service.create(dto);
    return { pickupPoint: point };
  }

  @Put(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um ponto de retirada (admin).' })
  async update(@Param('id') id: string, @Body() dto: UpdatePickupPointDto) {
    const point = await this.service.update(id, dto);
    return { pickupPoint: point };
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove um ponto de retirada (admin).' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
    return { success: true };
  }
}
