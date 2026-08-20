import { Body, Controller, Get, Ip, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  /** Configurações públicas — exclui o Access Token do gateway de pagamento. */
  @Get()
  @Public()
  @ApiOperation({ summary: 'Retorna as configurações públicas da loja.' })
  async getSettings() {
    const settings = await this.service.getPublicSettings();
    return { settings };
  }

  /** Configurações administrativas; informa se há token sem expor o segredo. */
  @Get('admin')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Retorna configurações administrativas sem expor o token MP.',
  })
  async getAdminSettings() {
    const settings = await this.service.getAdminSettings();
    return { settings };
  }

  @Put()
  @Roles(...ADMIN_ROLES)
  @RequireCapability('settings.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza as configurações da loja (admin).' })
  async updateSettings(
    @Body() dto: UpdateSettingsDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const settings = await this.service.update(dto, user, ip);
    const obj = settings.toJSON() as Record<string, unknown>;
    delete obj['mercadoPagoAccessToken'];
    return { settings: obj };
  }
}
