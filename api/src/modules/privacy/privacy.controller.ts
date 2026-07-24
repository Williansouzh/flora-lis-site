import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { EraseMyAccountDto, SubjectContactDto } from './dto/privacy.dto';
import { PrivacyService } from './privacy.service';

/**
 * Direitos do titular (LGPD): acesso/portabilidade e eliminação.
 *
 * `me/*` é self-service do cliente logado; `subjects/*` é a via do lojista
 * para atender titulares SEM conta (checkout convidado) que pedem pelos
 * canais de atendimento da loja.
 */
@ApiTags('privacy')
@ApiBearerAuth()
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly service: PrivacyService) {}

  @Get('me/export')
  @Roles('customer')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Exporta todos os dados do cliente autenticado.' })
  exportMe(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    return this.service.exportCustomer(user.sub, user, ip);
  }

  @Post('me/erase')
  @Roles('customer')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @ApiOperation({
    summary: 'Exclui a conta do cliente e anonimiza seus pedidos.',
  })
  eraseMe(
    @Body() dto: EraseMyAccountDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.service.eraseCustomer(user.sub, dto.password, user, ip);
  }

  @Post('subjects/export')
  @Roles('master')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({
    summary: 'Exporta os dados de um titular por e-mail/telefone (painel).',
  })
  exportSubject(
    @Body() dto: SubjectContactDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.service.exportSubject(dto, user, ip);
  }

  @Post('subjects/erase')
  @Roles('master')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary:
      'Anonimiza pedidos e remove conta/inscrições de um titular (painel).',
  })
  eraseSubject(
    @Body() dto: SubjectContactDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.service.eraseSubject(dto, user, ip);
  }
}
