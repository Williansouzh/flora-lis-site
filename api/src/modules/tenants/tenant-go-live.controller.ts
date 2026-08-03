import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Ip,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { currentTenant } from 'src/common/tenant-context';
import { AuditService } from '../audit/audit.service';
import { GoLiveService } from './go-live.service';
import type { TenantDocument } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';

/** Boundary HTTP do checklist e da publicação da vitrine. */
@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly goLive: GoLiveService,
    private readonly audit: AuditService,
  ) {}

  @Get('me/go-live')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Checklist de pré-voo e estado de publicação da loja.' })
  async goLiveStatus() {
    return this.goLive.status(await this.requireCurrentTenant());
  }

  @Post('me/go-live')
  @Roles('master')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Publica a loja (vitrine no ar) após o pré-voo.' })
  async publish(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    const tenant = await this.requireCurrentTenant();
    if (tenant.isLive) return this.goLive.status(tenant);

    const status = await this.goLive.status(tenant);
    if (!status.ready) {
      throw new ForbiddenException(
        'A loja ainda não cumpriu os itens obrigatórios para publicar.',
      );
    }

    const updated = await this.tenants.update(tenant.id as string, {
      goLiveAt: new Date(),
    });
    await this.audit.record({
      action: 'tenant.published',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: `Loja "${tenant.name}" publicada (vitrine no ar).`,
    });
    return this.goLive.status(updated);
  }

  @Delete('me/go-live')
  @Roles('master')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Despublica a loja (volta a rascunho).' })
  async unpublish(@CurrentUser() user: AuthenticatedUser, @Ip() ip: string) {
    const tenant = await this.requireCurrentTenant();
    if (!tenant.goLiveAt) return this.goLive.status(tenant);

    const updated = await this.tenants.update(tenant.id as string, {
      goLiveAt: null,
    });
    await this.audit.record({
      action: 'tenant.unpublished',
      actor: user,
      ip,
      entity: 'tenant',
      entityId: tenant.id as string,
      summary: `Loja "${tenant.name}" despublicada (voltou a rascunho).`,
    });
    return this.goLive.status(updated);
  }

  private async requireCurrentTenant(): Promise<TenantDocument> {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return tenant;
  }
}
