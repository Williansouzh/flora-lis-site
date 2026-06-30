import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RegisterCustomerDto } from '../customers/dto/register-customer.dto';

@ApiTags('auth')
@Throttle({ default: { limit: 5, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('admin/login')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Login do painel (retorna token ou inicia 2FA).' })
  loginAdmin(@Body() dto: LoginDto) {
    return this.service.loginAdmin(dto);
  }

  @Post('admin/verify-otp')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Verifica o código OTP do 2FA e retorna o token de sessão.' })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.service.verifyOtp(dto.pendingToken, dto.code);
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
  loginCustomer(@Body() dto: LoginDto) {
    return this.service.loginCustomer(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna o usuário do token atual.' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user };
  }
}
