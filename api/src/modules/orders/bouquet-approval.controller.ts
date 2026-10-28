import { Body, Controller, HttpCode, Ip, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { BouquetApprovalService } from './bouquet-approval.service';
import {
  BouquetPreviewDecisionDto,
  SendBouquetPreviewDto,
} from './dto/bouquet-preview.dto';

/**
 * Aprovação do buquê pronto. Enviar e liberar são da loja; responder é do
 * comprador, autenticado pelo token do acompanhamento — o mesmo padrão do
 * consentimento de substituição, com limite de tentativas contra força bruta.
 */
@ApiTags('orders')
@Controller('orders')
export class BouquetApprovalController {
  constructor(private readonly approvals: BouquetApprovalService) {}

  @Post(':id/bouquet-previews')
  @Roles(...ADMIN_ROLES)
  @HttpCode(201)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Envia a foto do buquê pronto para o comprador aprovar (admin).',
    description:
      'Abre uma rodada com o prazo configurado na loja; uma rodada anterior ' +
      'ainda sem resposta é substituída.',
  })
  async send(
    @Param('id') id: string,
    @Body() dto: SendBouquetPreviewDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const order = await this.approvals.send(id, dto, actor, ip);
    return { order };
  }

  @Post(':id/bouquet-previews/release')
  @Roles(...ADMIN_ROLES)
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Libera o envio sem aguardar a aprovação do comprador (admin).',
  })
  async release(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const order = await this.approvals.release(id, actor, ip);
    return { order };
  }

  @Post(':id/bouquet-previews/decision')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Comprador aprova a foto do buquê ou pede ajuste.',
  })
  async decide(
    @Param('id') id: string,
    @Body() dto: BouquetPreviewDecisionDto,
  ) {
    const order = await this.approvals.decideByToken(
      id,
      dto.token,
      dto.approve,
      dto.comment,
    );
    return { order };
  }
}
