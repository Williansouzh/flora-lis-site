import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as bcrypt from 'bcryptjs';
import { Roles } from 'src/common/decorators/roles.decorator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { UsersService } from '../users/users.service';
import { ResetUserPasswordDto, UpdateTenantDto } from './dto/update-tenant.dto';
import { PlanReconciliationService } from './plan-reconciliation.service';
import { TenantPurgeService } from './tenant-purge.service';
import { TenantsService } from './tenants.service';

/** Operações de suporte reservadas ao plano de controle da plataforma. */
@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
    private readonly purge: TenantPurgeService,
    private readonly reconciliation: PlanReconciliationService,
  ) {}

  @Get()
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista lojas paginadas com contagens (plataforma).' })
  async listAll(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [{ items, total }, summary] = await Promise.all([
      this.tenants.listAllPaginated(page, limit),
      this.tenants.platformSummary(),
    ]);
    const counts = await this.tenants.countsByTenant(
      items.map((tenant) => tenant.id as string),
    );
    return {
      tenants: items.map((tenant) => ({
        ...tenant,
        stats: counts.get(tenant.id as string) ?? {
          products: 0,
          orders: 0,
          admins: 0,
          ordersThisMonth: 0,
        },
      })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      summary,
    };
  }

  @Patch(':id')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza uma loja (status, plano, domínio).' })
  async updateTenant(@Param('id') id: string, @Body() dto: UpdateTenantDto) {
    const updated = await this.tenants.update(id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.plan !== undefined ? { plan: dto.plan } : {}),
      ...(dto.customDomain !== undefined
        ? dto.customDomain === ''
          ? {
              customDomain: null,
              customDomainStatus: 'pending' as const,
              customDomainToken: null,
              customDomainVerifiedAt: null,
            }
          : {
              customDomain: dto.customDomain,
              customDomainStatus: 'verified' as const,
              customDomainVerifiedAt: new Date(),
            }
        : {}),
    });
    if (dto.plan !== undefined) {
      await this.reconciliation.reconcileToPlan(updated, dto.plan);
    }
    return updated.toJSON();
  }

  @Delete(':id')
  @Roles('superadmin')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Exclui definitivamente uma loja e todos os seus dados.' })
  purgeTenant(@Param('id') id: string, @Query('confirm') confirm: string) {
    return this.purge.purge(id, confirm ?? '');
  }

  @Get(':id/users')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admins de uma loja (plataforma).' })
  async listTenantUsers(@Param('id') id: string) {
    const tenant = await this.tenants.findById(id);
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    const users = await this.users.findAllByTenant(id);
    return { users: users.map((user) => user.toJSON()) };
  }

  @Patch(':id/users/:userId/password')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Redefine a senha de um admin de loja (suporte).' })
  async resetTenantUserPassword(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const ok = await this.users.resetPassword(id, userId, passwordHash);
    if (!ok) throw new NotFoundException('Usuário não encontrado nesta loja.');
    return { ok: true };
  }
}
