import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import {
  ConsentDecisionDto,
  PublishSubstitutionPolicyDto,
} from './dto/substitution.dto';
import { SubstitutionService } from './substitution.service';

/**
 * Resposta do comprador ao pedido de troca. Pública e autenticada pelo token
 * do link — o mesmo padrão da página de acompanhamento do pedido —, com
 * limite de tentativas para que ninguém adivinhe token por força bruta.
 */
@ApiTags('substitutions')
@Controller('substitutions')
export class SubstitutionConsentController {
  constructor(private readonly substitutions: SubstitutionService) {}

  @Post(':id/consent')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Comprador aprova ou recusa a substituição pelo link recebido.',
  })
  async consent(@Param('id') id: string, @Body() dto: ConsentDecisionDto) {
    const substitutionProposal = await this.substitutions.decideByToken(
      id,
      dto.token,
      dto.approve,
    );
    return { substitutionProposal };
  }
}

/** Política de substituição da loja. */
@ApiTags('substitutions')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('substitution-policy')
export class SubstitutionPolicyController {
  constructor(private readonly substitutions: SubstitutionService) {}

  @Get()
  @ApiOperation({ summary: 'Política vigente de substituição.' })
  async current() {
    const substitutionPolicy = await this.substitutions.policy();
    return { substitutionPolicy };
  }

  @Put()
  @ApiOperation({
    summary: 'Publica uma nova versão da política.',
    description:
      'A versão anterior continua legível: propostas já criadas guardam a ' +
      'versão sob a qual foram decididas.',
  })
  async publish(@Body() dto: PublishSubstitutionPolicyDto) {
    const substitutionPolicy = await this.substitutions.publishPolicy(dto);
    return { substitutionPolicy };
  }
}
