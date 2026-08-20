import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import {
  QueryAssemblyJobsDto,
  RecordWasteDto,
  TransitionAssemblyJobDto,
} from './dto/assembly-job.dto';
import { ProductionService } from './production.service';

/** Painel da bancada: fila por data, separação de material e montagem. */
@ApiTags('assembly-jobs')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('assembly-jobs')
export class ProductionController {
  constructor(private readonly production: ProductionService) {}

  @Get()
  @ApiOperation({ summary: 'Fila de montagem, por estado e data prometida.' })
  async findAll(@Query() query: QueryAssemblyJobsDto) {
    const assemblyJobs = await this.production.list(query);
    return { assemblyJobs };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Job de montagem e o material separado.' })
  findOne(@Param('id') id: string) {
    return this.production.report(id);
  }

  @Post(':id/allocate')
  @RequireCapability('production.manage')
  @ApiOperation({
    summary: 'Separa o material da receita para o job.',
    description:
      'Material obrigatório sem saldo bloqueia o job: descobrir a falta na ' +
      'bancada, com o cliente esperando, é pior do que bloquear agora.',
  })
  async allocate(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const assemblyJob = await this.production.allocate(id, actor);
    return { assemblyJob };
  }

  @Post(':id/consume')
  @RequireCapability('production.manage')
  @ApiOperation({
    summary: 'Registra o consumo do material separado para o job.',
    description:
      'Baixa os lotes por FEFO, grava o movimento e congela o custo real. ' +
      'Consumo é fato append-only: reenviar não gasta duas vezes.',
  })
  consume(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.production.consume(id, actor);
  }

  @Post(':id/waste')
  @RequireCapability('production.manage')
  @ApiOperation({
    summary: 'Registra perda de material na bancada, com causa.',
  })
  async waste(
    @Param('id') id: string,
    @Body() dto: RecordWasteDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const wasteRecord = await this.production.recordWaste(id, dto, actor);
    return { wasteRecord };
  }

  @Patch(':id/state')
  @ApiOperation({ summary: 'Inicia, conclui, bloqueia ou cancela a montagem.' })
  async transition(
    @Param('id') id: string,
    @Body() dto: TransitionAssemblyJobDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const assemblyJob = await this.production.transition(
      id,
      dto.targetState,
      actor,
      dto.reason ?? '',
    );
    return { assemblyJob };
  }
}
