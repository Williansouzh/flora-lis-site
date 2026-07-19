import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { currentTenant, runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { UsersService } from '../users/users.service';
import { ProductsRepository } from '../products/products.repository';
import { SignupTenantDto } from './dto/signup-tenant.dto';
import {
  ResetUserPasswordDto,
  UpdateMyTenantDto,
  UpdateTenantDto,
} from './dto/update-tenant.dto';
import { PLAN_LABELS } from './plans';
import type { TenantDocument } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';

@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
    private readonly products: ProductsRepository,
  ) {}

  /** Cria uma nova loja + admin master. Endpoint público da plataforma. */
  @Post('signup')
  @Public()
  @HttpCode(201)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Cadastro de nova loja (tenant) na plataforma.' })
  async signup(@Body() dto: SignupTenantDto) {
    const tenant = await this.tenants.create({ name: dto.storeName, slug: dto.slug });

    // O AdminUser é tenant-escopado: cria dentro do contexto da nova loja.
    // Se a criação do admin falhar, remove o tenant — uma loja sem nenhum
    // acesso seria um beco sem saída (e o slug ficaria bloqueado).
    try {
      const passwordHash = await bcrypt.hash(dto.password, 10);
      await runWithTenant(tenantStoreOf(tenant), () =>
        this.users.create({
          name: dto.adminName,
          email: dto.email.toLowerCase().trim(),
          passwordHash,
          role: 'master',
        }),
      );
    } catch (err) {
      await this.tenants.remove(tenant.id as string);
      throw err;
    }

    return { tenant: this.toSafeTenant(tenant) };
  }

  /** Dados públicos da loja atual — o storefront exibe nome/status. */
  @Get('current')
  @Public()
  @ApiOperation({ summary: 'Dados públicos da loja atual (por host).' })
  async current() {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return { name: tenant.name, slug: tenant.slug };
  }

  /** Dados da loja atual (painel admin): plano, limites, onboarding. */
  @Get('me')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dados e plano da loja atual.' })
  async me() {
    const tenant = await this.requireCurrentTenant();
    return {
      ...this.toSafeTenant(tenant),
      planLabel: PLAN_LABELS[tenant.plan],
      limits: this.tenants.limitsFor(tenant.plan),
      // Consumo atual — o painel mostra "18 de 25 produtos" e sugere upgrade
      // ANTES de o lojista esbarrar no limite.
      usage: { products: await this.products.countAll() },
    };
  }

  /** Atualização da própria loja pelo admin (nome, domínio, onboarding). */
  @Patch('me')
  @Roles('master')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza dados da loja atual.' })
  async updateMe(@Body() dto: UpdateMyTenantDto) {
    const tenant = await this.requireCurrentTenant();

    if (dto.customDomain !== undefined && dto.customDomain !== '') {
      const limits = this.tenants.limitsFor(tenant.plan);
      if (!limits.allowCustomDomain) {
        throw new ForbiddenException('Domínio próprio é exclusivo do plano Profissional.');
      }
    }

    const updated = await this.tenants.update(tenant.id as string, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.customDomain !== undefined
        ? { customDomain: dto.customDomain === '' ? null : dto.customDomain }
        : {}),
      ...(dto.onboardingCompleted !== undefined
        ? { onboardingCompleted: dto.onboardingCompleted }
        : {}),
    });
    return this.toSafeTenant(updated);
  }

  // ——— Rotas de plataforma (superadmin) ———

  @Get()
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista todas as lojas com contagens (plataforma).' })
  async listAll() {
    const [all, counts] = await Promise.all([
      this.tenants.listAll(),
      this.tenants.countsByTenant(),
    ]);
    return all.map((t) => ({
      ...(t.toJSON() as Record<string, unknown>),
      stats: counts.get(t.id as string) ?? { products: 0, orders: 0, admins: 0 },
    }));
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
        ? { customDomain: dto.customDomain === '' ? null : dto.customDomain }
        : {}),
    });
    return updated.toJSON();
  }

  @Get(':id/users')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admins de uma loja (plataforma).' })
  async listTenantUsers(@Param('id') id: string) {
    const tenant = await this.tenants.findById(id);
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    const users = await this.users.findAllByTenant(id);
    return { users: users.map((u) => u.toJSON()) };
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

  private async requireCurrentTenant(): Promise<TenantDocument> {
    const ctx = currentTenant();
    const tenant = ctx ? await this.tenants.findById(ctx.tenantId) : null;
    if (!tenant) throw new NotFoundException('Loja não encontrada.');
    return tenant;
  }

  /** Shape público do tenant — sem IDs de billing internos. */
  private toSafeTenant(tenant: TenantDocument) {
    return {
      id: tenant.id as string,
      name: tenant.name,
      slug: tenant.slug,
      customDomain: tenant.customDomain,
      status: tenant.status,
      plan: tenant.plan,
      onboardingCompleted: tenant.onboardingCompleted,
    };
  }
}
