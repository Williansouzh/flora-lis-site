import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { DeliveryCapacityService } from './delivery-capacity.service';
import { DeliveryPromiseService } from './delivery-promise.service';
import {
  CreateDeliveryCapacityRuleDto,
  QueryDeliverySlotsDto,
  QuoteDeliveryPromiseDto,
  UpdateDeliveryCapacityRuleDto,
} from './dto/delivery-capacity.dto';

/** Configuração de capacidade, cutoff e blackout de entrega (D-017). */
@ApiTags('delivery-capacity')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('delivery-capacity')
export class DeliveryCapacityController {
  constructor(private readonly capacity: DeliveryCapacityService) {}

  @Get()
  @ApiOperation({ summary: 'Regras de capacidade da loja.' })
  async findAll() {
    const deliveryCapacityRules = await this.capacity.listRules();
    return { deliveryCapacityRules };
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Cria uma regra de capacidade, cutoff ou blackout.',
    description:
      'Sem nenhuma regra cadastrada a capacidade é ilimitada — cadastrar a ' +
      'primeira regra é o que liga o controle para a loja.',
  })
  async create(@Body() dto: CreateDeliveryCapacityRuleDto) {
    const deliveryCapacityRule = await this.capacity.createRule(dto);
    return { deliveryCapacityRule };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza uma regra de capacidade.' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateDeliveryCapacityRuleDto,
  ) {
    const deliveryCapacityRule = await this.capacity.updateRule(id, dto);
    return { deliveryCapacityRule };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove uma regra de capacidade.' })
  async remove(@Param('id') id: string) {
    await this.capacity.removeRule(id);
  }
}

/**
 * Vitrine: cotação de entrega com identidade e prazo. O checkout aceita a
 * promessa pelo `promiseId` — é assim que a taxa mostrada e a taxa cobrada
 * passam a ser comprovadamente a mesma.
 */
@ApiTags('delivery-capacity')
@Controller('delivery-promises')
export class DeliveryPromisesController {
  constructor(private readonly promises: DeliveryPromiseService) {}

  @Post('quote')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Cota a entrega e devolve uma promessa versionada.' })
  async quote(@Body() dto: QuoteDeliveryPromiseDto) {
    const deliveryPromise = await this.promises.quote(dto);
    return { deliveryPromise };
  }
}

/** Vitrine: janelas disponíveis para a data e o CEP informados. */
@ApiTags('delivery-capacity')
@Controller('delivery-slots')
export class DeliverySlotsController {
  constructor(private readonly capacity: DeliveryCapacityService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Janelas de entrega disponíveis em uma data.' })
  async findAll(@Query() query: QueryDeliverySlotsDto) {
    const deliverySlots = await this.capacity.availability(
      query.date,
      query.zipCode,
    );
    return { deliverySlots };
  }
}
