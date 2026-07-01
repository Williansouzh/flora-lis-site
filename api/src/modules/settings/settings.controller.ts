import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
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

  /** Configurações completas, incluindo token sensível — somente admin. */
  @Get('admin')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna todas as configurações (admin, inclui token MP).' })
  async getAdminSettings() {
    const settings = await this.service.getSettings();
    return { settings };
  }

  @Put()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza as configurações da loja (admin).' })
  async updateSettings(@Body() dto: UpdateSettingsDto) {
    const settings = await this.service.update(dto);
    const obj = settings.toJSON() as Record<string, unknown>;
    delete obj['mercadoPagoAccessToken'];
    return { settings: obj };
  }
}
