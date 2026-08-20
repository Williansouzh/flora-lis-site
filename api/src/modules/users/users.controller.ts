import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as bcrypt from 'bcryptjs';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import {
  ChangeMyPasswordDto,
  CreateTeamUserDto,
  UpdateTeamUserDto,
} from './dto/team.dto';
import { UsersService } from './users.service';
import { AccessService } from '../access/access.service';
import { currentTenant } from 'src/common/tenant-context';
import { TenantsService } from '../tenants/tenants.service';

/**
 * Equipe do painel da loja. O `master` gerencia os usuários; qualquer admin
 * troca a própria senha. Invariante: a loja nunca fica sem um `master`.
 */
@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly tenants: TenantsService,
    private readonly access: AccessService,
  ) {}

  @Get()
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Equipe do painel da loja atual.' })
  async list() {
    const users = await this.users.findAllInTenant();
    return { users: users.map((u) => u.toJSON()) };
  }

  @Post()
  @Roles('master')
  @RequireCapability('team.manage')
  @ApiBearerAuth()
  @HttpCode(201)
  @ApiOperation({ summary: 'Adiciona um usuário à equipe (master).' })
  async create(@Body() dto: CreateTeamUserDto) {
    const limits = this.tenants.limitsFor(currentTenant()?.plan ?? 'free');
    const currentUsers = await this.users.countInTenant();
    if (currentUsers >= limits.maxUsers) {
      throw new ForbiddenException(
        `Seu plano permite até ${limits.maxUsers} usuário(s). Faça upgrade para ampliar a equipe.`,
      );
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.users.create({
        name: dto.name.trim(),
        email: dto.email.toLowerCase().trim(),
        passwordHash,
        role: dto.role,
      });
      return user.toJSON();
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('Já existe um usuário com este email na loja.');
      }
      throw err;
    }
  }

  @Patch('me/password')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Troca a própria senha (exige a senha atual).' })
  async changeMyPassword(
    @CurrentUser() me: AuthenticatedUser,
    @Body() dto: ChangeMyPasswordDto,
  ) {
    const user = await this.users.findById(me.sub);
    if (!user || !(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Senha atual incorreta.');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.users.updatePasswordHash(user.id, passwordHash);
    return { ok: true };
  }

  @Patch(':id')
  @Roles('master')
  @RequireCapability('team.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza papel e/ou senha de um membro (master).' })
  async update(
    @CurrentUser() me: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateTeamUserDto,
  ) {
    if (dto.role === undefined && dto.password === undefined) {
      throw new BadRequestException('Informe o papel e/ou a nova senha.');
    }

    const target = await this.users.findById(id);
    if (!target || target.role === 'superadmin') {
      throw new NotFoundException('Usuário não encontrado.');
    }

    // Rebaixar o último master deixaria a loja sem dono.
    if (dto.role === 'gerente' && target.role === 'master') {
      const masters = await this.users.countMasters();
      if (masters <= 1) {
        throw new ForbiddenException(
          'A loja precisa de ao menos um proprietário (master).',
        );
      }
      if (target.id === me.sub) {
        throw new ForbiddenException('Você não pode rebaixar o próprio papel.');
      }
    }

    if (dto.role !== undefined) {
      await this.users.updateRole(id, dto.role);
      // O padrão do papel novo passa a valer; as concessões explícitas da
      // loja continuam valendo por cima dele.
      await this.access.roleChanged(id, dto.role);
    }
    if (dto.password !== undefined) {
      const passwordHash = await bcrypt.hash(dto.password, 10);
      await this.users.updatePasswordHash(id, passwordHash);
    }

    const updated = await this.users.findById(id);
    return updated!.toJSON();
  }

  @Delete(':id')
  @Roles('master')
  @RequireCapability('team.manage')
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove um membro da equipe (master).' })
  async remove(@CurrentUser() me: AuthenticatedUser, @Param('id') id: string) {
    if (id === me.sub) {
      throw new ForbiddenException('Você não pode remover a própria conta.');
    }
    const target = await this.users.findById(id);
    if (!target || target.role === 'superadmin') {
      throw new NotFoundException('Usuário não encontrado.');
    }
    if (target.role === 'master') {
      const masters = await this.users.countMasters();
      if (masters <= 1) {
        throw new ForbiddenException(
          'A loja precisa de ao menos um proprietário (master).',
        );
      }
    }
    await this.users.delete(id);
    // Sem isto, criar outro usuário poderia herdar a decisão de um antigo.
    await this.access.forgetUser(id);
  }
}
