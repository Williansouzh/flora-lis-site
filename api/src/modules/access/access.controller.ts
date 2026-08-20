import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import type { Capability } from 'src/common/access/capabilities';
import { AccessService } from './access.service';
import { DecidePermissionDto } from './dto/access.dto';

/**
 * Permissões da equipe. O papel continua definindo o padrão; aqui a loja
 * ajusta pessoa a pessoa — sem precisar promover alguém a dono para liberar
 * uma única ação.
 */
@ApiTags('access')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller()
export class AccessController {
  constructor(private readonly access: AccessService) {}

  @Get('permissions/catalog')
  @ApiOperation({ summary: 'Capabilities disponíveis e o que cada uma faz.' })
  catalog() {
    return { capabilities: this.access.catalog() };
  }

  @Get('users/me/permissions')
  @ApiOperation({ summary: 'Minhas capabilities efetivas.' })
  async mine(@CurrentUser() actor: AuthenticatedUser) {
    const capabilities = await this.access.capabilitiesOf(actor);
    return { role: actor.role, capabilities: [...capabilities].sort() };
  }

  @Get('users/:id/permissions')
  @RequireCapability('team.manage')
  @ApiOperation({ summary: 'Permissões efetivas de um membro da equipe.' })
  async describe(@Param('id') id: string) {
    return this.access.describe(id);
  }

  @Put('users/:id/permissions')
  @RequireCapability('team.manage')
  @ApiOperation({
    summary: 'Concede ou nega uma capability para um membro.',
    description:
      'Negar vence o padrão do papel. Ninguém altera as próprias permissões ' +
      'e o proprietário não perde a gestão da equipe.',
  })
  async decide(
    @Param('id') id: string,
    @Body() dto: DecidePermissionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.access.decide(
      id,
      { capability: dto.capability, effect: dto.effect, reason: dto.reason },
      actor,
    );
  }

  @Delete('users/:id/permissions/:capability')
  @RequireCapability('team.manage')
  @ApiOperation({ summary: 'Volta a capability ao padrão do papel.' })
  async reset(
    @Param('id') id: string,
    @Param('capability') capability: Capability,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.access.reset(id, capability, actor);
  }
}
