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

  @Get()
  @Public()
  @ApiOperation({ summary: 'Retorna as configurações da loja (público).' })
  async getSettings() {
    const settings = await this.service.getSettings();
    return { settings };
  }

  @Put()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza as configurações da loja (admin).' })
  async updateSettings(@Body() dto: UpdateSettingsDto) {
    const settings = await this.service.update(dto);
    return { settings };
  }
}
