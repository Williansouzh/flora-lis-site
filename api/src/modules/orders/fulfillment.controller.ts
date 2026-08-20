import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import {
  QueryFulfillmentsDto,
  TransitionFulfillmentDto,
} from './dto/fulfillment.dto';
import { FulfillmentOrchestratorService } from './fulfillment-orchestrator.service';

/**
 * Operação de execução: agendar, despachar, entregar e registrar falha. Fica
 * no módulo de pedidos porque toda transição também projeta na venda, que
 * continua sendo a leitura oficial.
 */
@ApiTags('fulfillments')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('fulfillments')
export class FulfillmentController {
  constructor(
    private readonly orchestrator: FulfillmentOrchestratorService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Execuções da loja, por estado.' })
  async findAll(@Query() query: QueryFulfillmentsDto) {
    const fulfillments = await this.orchestrator.list(query.state);
    return { fulfillments };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Execução e suas tarefas de entrega.' })
  findOne(@Param('id') id: string) {
    return this.orchestrator.report(id);
  }

  @Patch(':id/state')
  @ApiOperation({
    summary: 'Move a execução (agendar, despachar, entregar, falhar).',
    description:
      'Reenvio da mesma chave não repete efeito. A transição projeta o estado ' +
      'no pedido quando corresponde a saída para entrega ou entrega concluída.',
  })
  async transition(
    @Param('id') id: string,
    @Body() dto: TransitionFulfillmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const fulfillment = await this.orchestrator.transition(id, dto, actor, ip);
    return { fulfillment };
  }
}
