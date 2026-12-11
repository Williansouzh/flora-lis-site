import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import type { AuthenticatedUser, JwtPayload, Role } from 'src/common/roles';
import { TenantsService } from '../tenants/tenants.service';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { CustomersService } from '../customers/customers.service';
import { MailService } from '../mail/mail.service';
import { Otp, OtpDocument } from './schemas/otp.schema';
import {
  PasswordReset,
  PasswordResetDocument,
} from './schemas/password-reset.schema';
import {
  AppPairingGrant,
  AppPairingGrantDocument,
} from './schemas/app-pairing-grant.schema';
import { RegisterCustomerDto } from '../customers/dto/register-customer.dto';
import { LoginDto } from './dto/login.dto';
import { AuthAttemptService } from './auth-attempt.service';
import { currentTenantId } from 'src/common/tenant-context';
import {
  ImpersonationGrant,
  ImpersonationGrantDocument,
} from './schemas/impersonation-grant.schema';
import { generateOpaqueToken, hashOpaqueToken, hashOtp, passwordResetUrl } from './auth-credential-tokens';

export interface AuthResult {
  accessToken: string;
  user: { id: string; name: string; email: string; role: Role };
}

export interface PendingTwoFactorResult {
  requiresTwoFactor: true;
  pendingToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly twoFactorEnabled: boolean;
  /**
   * Hash válido para equalizar o caminho de senha quando a conta não existe.
   * É calculado uma vez no boot, nunca por request.
   */
  private readonly dummyPasswordHash = bcrypt.hashSync(
    'invalid-account-timing-placeholder',
    10,
  );

  constructor(
    private readonly users: UsersService,
    private readonly customers: CustomersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly authAttempts: AuthAttemptService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditService,
    @InjectModel(Otp.name) private readonly otpModel: Model<OtpDocument>,
    @InjectModel(PasswordReset.name)
    private readonly resetModel: Model<PasswordResetDocument>,
    @InjectModel(ImpersonationGrant.name)
    private readonly impersonationGrants: Model<ImpersonationGrantDocument>,
    @InjectModel(AppPairingGrant.name)
    private readonly appPairingGrants: Model<AppPairingGrantDocument>,
  ) {
    const wanted = this.config.get<boolean>('twoFactorEnabled') ?? true;
    // O 2FA é entregue por email. Sem SMTP configurado o OTP nunca chegaria e o
    // admin ficaria trancado para fora — então caímos para login direto.
    if (wanted && !this.mail.isEnabled && process.env.NODE_ENV === 'production') {
      throw new Error(
        'TWO_FACTOR_ENABLED=true exige SMTP_HOST em produção. Configure SMTP ou desabilite 2FA conscientemente.',
      );
    }
    if (wanted && !this.mail.isEnabled) {
      this.logger.warn(
        'TWO_FACTOR_ENABLED=true mas SMTP não configurado — 2FA desativado para não bloquear o login. Configure SMTP_* para ativar o 2FA.',
      );
      this.twoFactorEnabled = false;
    } else {
      this.twoFactorEnabled = wanted;
    }
  }

  /** Login do painel administrativo (com 2FA quando habilitado). */
  async loginAdmin(
    dto: LoginDto,
    clientIp?: string,
  ): Promise<AuthResult | PendingTwoFactorResult> {
    await this.authAttempts.assertAllowed(
      'admin-password',
      dto.email,
      clientIp,
    );
    const user = await this.users.findByEmail(dto.email);
    const passwordMatches = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? this.dummyPasswordHash,
    );
    if (!user || !passwordMatches) {
      await this.authAttempts.recordFailure(
        'admin-password',
        dto.email,
        clientIp,
      );
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }
    await this.authAttempts.clear('admin-password', dto.email, clientIp);

    if (!this.twoFactorEnabled) {
      return this.buildResult(
        {
          sub: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          tenantId: user.tenantId?.toString(),
          sessionVersion: user.sessionVersion ?? 0,
          ...(user.locale ? { locale: user.locale } : {}),
        },
        this.config.get<string>('jwtAdminExpiresIn') as string,
      );
    }

    // OTP de 6 dígitos com TTL de 10 min. `randomInt` (CSPRNG) e não
    // `Math.random()`: o segundo é previsível a partir de saídas observadas —
    // num 2FA isso permitiria adivinhar o código de outro admin.
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.otpModel.deleteMany({ adminUserId: new Types.ObjectId(user.id) });
    await this.otpModel.create({
      adminUserId: new Types.ObjectId(user.id),
      codeHash: hashOtp(this.config.get<string>('authSecret') as string, user.id, code),
      expiresAt,
      used: false,
    });

    // Envia OTP por email (best-effort — não falha o login).
    void this.mail.sendOtp(user.email, user.name, code);

    // Token temporário que só autoriza a rota /auth/admin/verify-otp.
    const pendingToken = await this.jwt.signAsync(
      { sub: user.id, purpose: '2fa' } as JwtPayload & { purpose: string },
      { expiresIn: '10m' },
    );

    return { requiresTwoFactor: true, pendingToken };
  }

  /** Verifica o OTP e retorna o token de sessão completo. */
  async verifyOtp(pendingToken: string, code: string): Promise<AuthResult> {
    let payload: { sub: string; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync(pendingToken);
    } catch {
      throw new UnauthorizedException('Token expirado ou inválido.');
    }

    if (payload.purpose !== '2fa') {
      throw new UnauthorizedException('Token inválido.');
    }

    // Busca e consome em uma única operação: duas requisições concorrentes não
    // conseguem reutilizar o mesmo desafio.
    const otp = await this.otpModel.findOneAndUpdate({
      adminUserId: new Types.ObjectId(payload.sub),
      codeHash: hashOtp(this.config.get<string>('authSecret') as string, payload.sub, code),
      used: false,
      expiresAt: { $gt: new Date() },
    }, { $set: { used: true } }, { new: true });

    if (!otp) {
      throw new UnauthorizedException('Código incorreto ou expirado.');
    }

    const user = await this.users.findById(payload.sub);
    if (!user) throw new UnauthorizedException('Usuário não encontrado.');

    return this.buildResult(
      {
        sub: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId?.toString(),
        sessionVersion: user.sessionVersion ?? 0,
        ...(user.locale ? { locale: user.locale } : {}),
      },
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
        tenantId: customer.tenantId?.toString(),
      },
      this.config.get<string>('jwtCustomerExpiresIn') as string,
    );
  }

  /** Login de cliente. */
  async loginCustomer(dto: LoginDto, clientIp?: string): Promise<AuthResult> {
    await this.authAttempts.assertAllowed(
      'customer-password',
      dto.email,
      clientIp,
    );
    const customer = await this.customers.findByEmail(dto.email);
    const passwordMatches = await bcrypt.compare(
      dto.password,
      customer?.passwordHash ?? this.dummyPasswordHash,
    );
    if (!customer || !passwordMatches) {
      await this.authAttempts.recordFailure(
        'customer-password',
        dto.email,
        clientIp,
      );
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }
    await this.authAttempts.clear('customer-password', dto.email, clientIp);
    return this.buildResult(
      {
        sub: customer.id,
        name: customer.name,
        email: customer.email,
        role: 'customer',
        tenantId: customer.tenantId?.toString(),
      },
      this.config.get<string>('jwtCustomerExpiresIn') as string,
    );
  }

  /**
   * Inicia o "esqueci minha senha": gera token de uso único (30 min), guarda
   * só o hash e envia o link por email. SEMPRE silencioso quanto à existência
   * do email — a resposta é idêntica com ou sem conta.
   */
  async requestPasswordReset(email: string, resetBaseUrl: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;

    if (!this.mail.isEnabled) {
      this.logger.warn({
        event: 'password_reset_email_unavailable',
        tenantId: currentTenantId() ?? 'platform',
      });
      return;
    }

    const token = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(token);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await this.resetModel.deleteMany({ adminUserId: user._id });
    await this.resetModel.create({ adminUserId: user._id, tokenHash, expiresAt });

    const link = passwordResetUrl(resetBaseUrl, token);
    // O MailService assina o email com o nome da loja do contexto atual.
    void this.mail.sendPasswordReset(user.email, user.name, link);
  }

  /** Conclui o reset: valida o token, marca como usado e troca a senha. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashOpaqueToken(token);
    // Consome por compare-and-swap antes de alterar a credencial. Duas
    // requisições concorrentes não conseguem validar o mesmo link.
    const reset = await this.resetModel.findOneAndUpdate(
      {
        tokenHash,
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true },
    );
    // findById do usuário é tenant-escopado: um link emitido na loja A não
    // redefine senha se usado no host da loja B.
    const user = reset
      ? await this.users.findById(reset.adminUserId.toString())
      : null;
    if (!reset || !user) {
      throw new BadRequestException('Link inválido ou expirado. Solicite um novo.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.users.updatePasswordHash(user.id, passwordHash);
    await this.authAttempts.clear('admin-password', user.email, undefined);
    this.logger.log({
      event: 'password_reset_completed',
      tenantId: currentTenantId() ?? 'platform',
      userId: user.id,
    });
  }

  async revokeAdminSessions(userId: string): Promise<void> {
    const revoked = await this.users.revokeSessions(userId);
    if (!revoked) throw new UnauthorizedException('Usuário não encontrado.');
  }

  /**
   * Suporte "entra como loja": o superadmin recebe um token de MASTER daquela
   * loja, curto (15min) e carimbado com `impersonatedBy`. A loja continua com
   * sua isolação normal (o JwtStrategy valida o tenantId contra o host). Ação
   * auditada — é um poder sensível.
   */
  async impersonate(
    tenantId: string,
    superadmin: AuthenticatedUser,
    ip?: string,
  ): Promise<{ code: string; storeUrl: string }> {
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant) throw new NotFoundException('Loja não encontrada.');

    const admins = await this.users.findAllByTenant(tenantId);
    const master = admins.find((u) => u.role === 'master');
    if (!master) {
      throw new NotFoundException('A loja não tem um administrador master.');
    }

    const code = generateOpaqueToken();
    await this.impersonationGrants.create({
      codeHash: hashOpaqueToken(code),
      tenantId: new Types.ObjectId(tenantId),
      adminUserId: master._id,
      impersonatedBy: new Types.ObjectId(superadmin.sub),
      expiresAt: new Date(Date.now() + 60_000),
      used: false,
    });

    await this.audit.record({
      action: 'support.impersonate',
      actor: superadmin,
      ip,
      entity: 'tenant',
      entityId: tenantId,
      summary: `Suporte entrou como a loja "${tenant.slug}"`,
    });

    const platformDomain =
      this.config.get<string>('platformDomain') ?? 'floruna.com.br';
    const storeUrl = tenant.customDomain
      ? `https://${tenant.customDomain}`
      : `https://${tenant.slug}.${platformDomain}`;
    return { code, storeUrl };
  }

  async exchangeImpersonation(code: string): Promise<AuthResult> {
    const tenantId = currentTenantId();
    if (!tenantId) throw new UnauthorizedException('Loja não resolvida.');
    const grant = await this.impersonationGrants.findOneAndUpdate(
      {
        codeHash: hashOpaqueToken(code),
        tenantId: new Types.ObjectId(tenantId),
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true },
    );
    if (!grant) throw new UnauthorizedException('Grant inválido, usado ou expirado.');
    const user = await this.users.findById(grant.adminUserId.toString());
    if (!user || user.role !== 'master') {
      throw new UnauthorizedException('Administrador da loja não encontrado.');
    }
    return this.buildResult(
      {
        sub: user.id,
        name: user.name,
        email: user.email,
        role: 'master',
        tenantId,
        sessionVersion: user.sessionVersion ?? 0,
        impersonatedBy: grant.impersonatedBy.toString(),
      },
      '15m',
    );
  }

  /**
   * QR code de "App móvel": grant de uso único que leva a sessão de quem está
   * no painel para o app Minhas Lojas. Vale 2 minutos e só na loja em que foi
   * gerado. Sessão de suporte (impersonação) não gera: ela é curta e auditada
   * de propósito, e o app a transformaria numa sessão longa e silenciosa.
   */
  async createAppPairing(
    user: AuthenticatedUser,
    ip?: string,
  ): Promise<{ code: string; expiresAt: string }> {
    const tenantId = currentTenantId();
    if (!tenantId || user.tenantId !== tenantId) {
      throw new ForbiddenException('Gere o QR code pelo painel da própria loja.');
    }
    if (user.impersonatedBy) {
      throw new ForbiddenException('Sessões de suporte não podem conectar o app.');
    }

    const code = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + APP_PAIRING_TTL_MS);
    await this.appPairingGrants.create({
      codeHash: hashOpaqueToken(code),
      tenantId: new Types.ObjectId(tenantId),
      adminUserId: new Types.ObjectId(user.sub),
      sessionVersion: user.sessionVersion ?? 0,
      expiresAt,
      used: false,
    });

    await this.audit.record({
      action: 'auth.app_pairing',
      actor: user,
      ip,
      entity: 'user',
      entityId: user.sub,
      summary: 'QR code de acesso ao app móvel gerado',
    });

    return { code, expiresAt: expiresAt.toISOString() };
  }

  /**
   * Login automático logo após o cadastro: grant de uso único (2 min) que o site
   * troca por sessão normal NO ENDEREÇO DA LOJA (o cookie é por host, então o
   * cadastro em floruna.com.br não consegue logar em <loja>.floruna.com.br sem
   * este grant). Usa o mesmo grant e a mesma troca do QR do app
   * (`admin/app-pairing/exchange`), que devolve a sessão comum do painel.
   *
   * Nasce só na resposta do próprio cadastro, de quem acabou de definir a
   * senha, então não dá poder novo. Pula o OTP por e-mail desta primeira
   * entrada (o e-mail ainda nem foi usado); os logins seguintes seguem o 2FA.
   */
  async createSignupLoginGrant(
    tenantId: string,
    user: { id: string; sessionVersion?: number },
  ): Promise<string> {
    const code = generateOpaqueToken();
    await this.appPairingGrants.create({
      codeHash: hashOpaqueToken(code),
      tenantId: new Types.ObjectId(tenantId),
      adminUserId: new Types.ObjectId(user.id),
      sessionVersion: user.sessionVersion ?? 0,
      expiresAt: new Date(Date.now() + APP_PAIRING_TTL_MS),
      used: false,
    });
    return code;
  }

  async exchangeAppPairing(code: string): Promise<AuthResult> {
    const tenantId = currentTenantId();
    if (!tenantId) throw new UnauthorizedException('Loja não resolvida.');
    const grant = await this.appPairingGrants.findOneAndUpdate(
      {
        codeHash: hashOpaqueToken(code),
        tenantId: new Types.ObjectId(tenantId),
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true },
    );
    if (!grant) {
      throw new UnauthorizedException('QR code expirado ou já usado. Gere outro no painel.');
    }

    const user = await this.users.findById(grant.adminUserId.toString());
    const sessionVersion = user?.sessionVersion ?? 0;
    if (!user || user.tenantId?.toString() !== tenantId || sessionVersion !== grant.sessionVersion) {
      throw new UnauthorizedException('QR code expirado ou já usado. Gere outro no painel.');
    }

    return this.buildResult(
      {
        sub: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId,
        sessionVersion,
        ...(user.locale ? { locale: user.locale } : {}),
      },
      this.config.get<string>('jwtAdminExpiresIn') as string,
    );
  }

  /**
   * Reemite o token do operador a partir do estado ATUAL no banco.
   *
   * Existe para a troca de idioma: a preferência viaja no JWT (o proxy a lê no
   * edge, sem consultar o banco), então salvar sem reemitir deixaria o
   * operador vendo o idioma antigo até a sessão expirar. NÃO mexe em
   * `sessionVersion` — trocar de idioma não é evento de segurança e não deve
   * derrubar as outras abas.
   */
  async reissueAdminSession(userId: string): Promise<AuthResult> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException('Usuário não encontrado.');

    return this.buildResult(
      {
        sub: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId?.toString(),
        sessionVersion: user.sessionVersion ?? 0,
        ...(user.locale ? { locale: user.locale } : {}),
      },
      this.config.get<string>('jwtAdminExpiresIn') as string,
    );
  }

  private async buildResult(payload: JwtPayload, expiresIn: string): Promise<AuthResult> {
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

/** Tempo para apontar a câmera: o grant vale uma sessão de painel inteira. */
export const APP_PAIRING_TTL_MS = 2 * 60 * 1000;
