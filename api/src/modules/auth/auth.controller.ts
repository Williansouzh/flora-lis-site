import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import { ChangeMyLocaleDto } from '../users/dto/team.dto';
import { UsersService } from '../users/users.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { ADMIN_ROLES } from 'src/common/roles';
import { Roles } from 'src/common/decorators/roles.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
} from './dto/password-reset.dto';
import { RegisterCustomerDto } from '../customers/dto/register-customer.dto';
import { ImpersonationExchangeDto } from './dto/impersonation-exchange.dto';
import { AppPairingExchangeDto } from './dto/app-pairing-exchange.dto';

/**
 * Base URL pública da loja que originou a request — o link de reset precisa
 * apontar para o MESMO host em que o lojista está (subdomínio ou domínio
 * próprio), não para um domínio global.
 */
function resetBaseUrl(req: Request): string {
  const host =
    (req.headers['x-tenant-host'] as string | undefined) ?? req.headers.host ?? '';
  const clean = host.trim();
  if (!clean) return '';
  const isLocal = clean.startsWith('localhost') || clean.startsWith('127.');
  return `${isLocal ? 'http' : 'https'}://${clean}`;
}

@ApiTags('auth')
@Throttle({
  default: {
    limit: process.env.NODE_ENV === 'test' ? 1_000 : 5,
    ttl: 60_000,
    blockDuration: 15 * 60_000,
  },
})
@Controller('auth')
export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly users: UsersService,
  ) {}

  @Post('admin/login')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Login do painel (retorna token ou inicia 2FA).' })
  loginAdmin(@Body() dto: LoginDto, @Req() req: Request) {
    return this.service.loginAdmin(dto, req.ip);
  }

  @Post('admin/verify-otp')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Verifica o código OTP do 2FA e retorna o token de sessão.' })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.service.verifyOtp(dto.pendingToken, dto.code);
  }

  @Post('admin/forgot-password')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envia o link de redefinição de senha do admin.' })
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    await this.service.requestPasswordReset(dto.email, resetBaseUrl(req));
    // Resposta idêntica com ou sem conta — não revela emails cadastrados.
    return { ok: true };
  }

  @Post('admin/reset-password')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Conclui a redefinição de senha com o token do email.' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.service.resetPassword(dto.token, dto.password);
    return { ok: true };
  }

  @Post('admin/revoke-sessions')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoga todas as sessões administrativas do usuário.' })
  async revokeSessions(@CurrentUser() user: AuthenticatedUser) {
    await this.service.revokeAdminSessions(user.sub);
    return { ok: true };
  }

  /** Suporte: superadmin obtém um token de MASTER de uma loja (auditado). */
  @Post('admin/impersonate/:tenantId')
  @Roles('superadmin')
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Entra como uma loja (impersonation de suporte).' })
  async impersonate(
    @Param('tenantId') tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.service.impersonate(tenantId, user, req.ip);
  }

  @Post('admin/impersonation/exchange')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Troca grant de suporte de uso único por sessão curta.' })
  exchangeImpersonation(@Body() dto: ImpersonationExchangeDto) {
    return this.service.exchangeImpersonation(dto.code);
  }

  @Post('admin/app-pairing')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(201)
  @ApiOperation({ summary: 'Gera o QR code de acesso ao app móvel (uso único, 2 min).' })
  createAppPairing(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.service.createAppPairing(user, req.ip);
  }

  @Post('admin/app-pairing/exchange')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Troca o QR code do app móvel pela sessão do painel.' })
  exchangeAppPairing(@Body() dto: AppPairingExchangeDto) {
    return this.service.exchangeAppPairing(dto.code);
  }

  @Post('register')
  @Public()
  @HttpCode(201)
  @ApiOperation({ summary: 'Cadastro de cliente.' })
  register(@Body() dto: RegisterCustomerDto) {
    return this.service.registerCustomer(dto);
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Login de cliente.' })
  loginCustomer(@Body() dto: LoginDto, @Req() req: Request) {
    return this.service.loginCustomer(dto, req.ip);
  }

  @Patch('admin/locale')
  @Roles('master', 'gerente', 'caixa', 'superadmin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Define o idioma do painel e reemite a sessão com ele.',
  })
  async changeLocale(
    @CurrentUser() me: AuthenticatedUser,
    @Body() dto: ChangeMyLocaleDto,
  ) {
    await this.users.updateLocale(me.sub, dto.locale);
    /*
     * Reemite na MESMA resposta. O idioma viaja no JWT — o proxy o lê no edge,
     * sem consultar o banco — então salvar sem reemitir deixaria o operador
     * vendo o idioma antigo até a sessão expirar.
     */
    return this.service.reissueAdminSession(me.sub);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna o usuário do token atual.' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user };
  }
}
