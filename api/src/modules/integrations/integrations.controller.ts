import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { IntegrationsService } from './integrations.service';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';

@ApiTags('integrations')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@PlanFeature('allowIntegrations')
@RequireCapability('integrations.manage')
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}
  @Get() @ApiOperation({ summary: 'Configuração de webhooks da loja.' })
  get() { return this.service.get(); }
  @Put() @ApiOperation({ summary: 'Atualiza endpoint, eventos ou gira o segredo.' })
  update(@Body() dto: UpdateIntegrationDto) { return this.service.update(dto); }
}
