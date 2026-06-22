import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { JwtPayload, Role } from 'src/common/roles';
import { UsersService } from '../users/users.service';
import { CustomersService } from '../customers/customers.service';
import { RegisterCustomerDto } from '../customers/dto/register-customer.dto';
import { LoginDto } from './dto/login.dto';

export interface AuthResult {
  accessToken: string;
  user: { id: string; name: string; email: string; role: Role };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly customers: CustomersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /** Login do painel administrativo. */
  async loginAdmin(dto: LoginDto): Promise<AuthResult> {
    const user = await this.users.findByEmail(dto.email);
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }
    return this.buildResult(
      { sub: user.id, name: user.name, email: user.email, role: user.role },
      this.config.get<string>('jwtAdminExpiresIn') as string,
    );
  }

  /** Cadastro de cliente (login opcional na loja). Já retorna autenticado. */
  async registerCustomer(dto: RegisterCustomerDto): Promise<AuthResult> {
    const customer = await this.customers.register(dto);
    return this.buildResult(
      {
        sub: customer.id,
        name: customer.name,
        email: customer.email,
        role: 'customer',
      },
      this.config.get<string>('jwtCustomerExpiresIn') as string,
    );
  }

  /** Login de cliente. */
  async loginCustomer(dto: LoginDto): Promise<AuthResult> {
    const customer = await this.customers.findByEmail(dto.email);
    if (
      !customer ||
      !(await bcrypt.compare(dto.password, customer.passwordHash))
    ) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }
    return this.buildResult(
      {
        sub: customer.id,
        name: customer.name,
        email: customer.email,
        role: 'customer',
      },
      this.config.get<string>('jwtCustomerExpiresIn') as string,
    );
  }

  private async buildResult(
    payload: JwtPayload,
    expiresIn: string,
  ): Promise<AuthResult> {
    const accessToken = await this.jwt.signAsync(payload, {
      expiresIn: expiresIn as `${number}${'h' | 'd' | 'm' | 's'}`,
    });
    return {
      accessToken,
      user: {
        id: payload.sub,
        name: payload.name,
        email: payload.email,
        role: payload.role,
      },
    };
  }
}
