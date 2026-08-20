import { Body, Controller, Get, Ip, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import {
  DecideSubstitutionDto,
  ProposeSubstitutionDto,
} from '../substitution/dto/substitution.dto';
import { SubstitutionService } from '../substitution/substitution.service';
import { SubstitutionOrchestratorService } from './substitution-orchestrator.service';

/**
 * Operação de substituição pela loja. Propor e aplicar exigem papel
 * administrativo; **aprovar em nome do comprador não é possível** quando o
 * pedido pede para perguntar antes.
 */
@ApiTags('substitutions')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('substitutions')
export class SubstitutionAdminController {
  constructor(
    private readonly orchestrator: SubstitutionOrchestratorService,
    private readonly substitutions: SubstitutionService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Propostas pendentes ou de um pedido.' })
  async findAll(@Query('orderId') orderId?: string) {
    const substitutionProposals = orderId
      ? await this.substitutions.listByOrder(orderId)
      : await this.substitutions.listPending();
    return { substitutionProposals };
  }

  @Post()
  @ApiOperation({
    summary: 'Propõe substituir um material do pedido.',
    description:
      'Pedido fechado como exato recusa a proposta. Pré-aprovado dentro do ' +
      'teto de custo já nasce aprovado; o resto vira pergunta com prazo, e o ' +
      'token do link volta uma única vez nesta resposta.',
  })
  async propose(
    @Body() dto: ProposeSubstitutionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const { proposal, consentToken } = await this.orchestrator.propose(
      dto,
      actor,
      ip,
    );
    return { substitutionProposal: proposal, consentToken };
  }

  @Post(':id/decision')
  @ApiOperation({
    summary: 'Registra a decisão pela loja (recusa ou aprovação autorizada).',
  })
  async decide(
    @Param('id') id: string,
    @Body() dto: DecideSubstitutionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const substitutionProposal = await this.substitutions.decideByOperator(
      id,
      dto.approve,
      actor,
      dto.reason ?? '',
    );
    return { substitutionProposal };
  }

  @Post(':id/apply')
  @ApiOperation({
    summary: 'Aplica a substituição aprovada e registra a resolução no pedido.',
  })
  async apply(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const substitutionProposal = await this.orchestrator.apply(id, actor, ip);
    return { substitutionProposal };
  }
}
