import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { runWithTenant, type TenantStore } from 'src/common/tenant-context';
import type { AuditService } from '../audit/audit.service';
import type { CustomersService } from '../customers/customers.service';
import type { MailService } from '../mail/mail.service';
import type { TenantsService } from '../tenants/tenants.service';
import type { UsersService } from '../users/users.service';
import type { AuthAttemptService } from './auth-attempt.service';
import { AuthService } from './auth.service';
import type { AppPairingGrantDocument } from './schemas/app-pairing-grant.schema';
import type { ImpersonationGrantDocument } from './schemas/impersonation-grant.schema';
import type { OtpDocument } from './schemas/otp.schema';
import type { PasswordResetDocument } from './schemas/password-reset.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

const TENANT: TenantStore = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'flores',
  name: 'Flores',
  plan: 'pro',
});
const USER = {
  id: '507f1f77bcf86cd799439012',
  _id: '507f1f77bcf86cd799439012',
  name: 'Ana',
  email: 'ana@example.com',
  role: 'master' as const,
  tenantId: TENANT.tenantId,
  sessionVersion: 2,
};

function build(twoFactorEnabled = false, mailEnabled = true) {
  const users = {
    findById: jest.fn().mockResolvedValue(USER),
    findByEmail: jest.fn().mockResolvedValue({
      ...USER,
      passwordHash: bcrypt.hashSync('Senha#123', 4),
    }),
    findAllByTenant: jest.fn().mockResolvedValue([USER]),
    updatePasswordHash: jest.fn().mockResolvedValue(undefined),
    revokeSessions: jest.fn().mockResolvedValue(true),
  } as unknown as UsersService;
  const customers = {
    register: jest.fn(),
    findByEmail: jest.fn(),
  } as unknown as CustomersService;
  const jwt = {
    verifyAsync: jest.fn().mockResolvedValue({ sub: USER.id, purpose: '2fa' }),
    signAsync: jest.fn().mockResolvedValue('signed-session'),
  } as unknown as JwtService;
  const config = {
    get: jest.fn((key: string) => ({
      twoFactorEnabled,
      authSecret: 'auth-secret-tests',
      jwtAdminExpiresIn: '1h',
      jwtCustomerExpiresIn: '30d',
      platformDomain: 'flora.test',
    })[key]),
  } as unknown as ConfigService;
  const mail = {
    isEnabled: mailEnabled,
    sendOtp: jest.fn().mockResolvedValue(undefined),
    sendPasswordReset: jest.fn().mockResolvedValue(undefined),
  } as unknown as MailService;
  const authAttempts = {
    assertAllowed: jest.fn().mockResolvedValue(undefined),
    recordFailure: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuthAttemptService;
  const tenants = {
    findById: jest.fn().mockResolvedValue({
      id: TENANT.tenantId, slug: TENANT.slug, customDomain: null,
    }),
  } as unknown as TenantsService;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const otpModel = {
    findOneAndUpdate: jest.fn(), deleteMany: jest.fn(), create: jest.fn(),
  } as unknown as Model<OtpDocument>;
  const resetModel = {
    findOneAndUpdate: jest.fn(), deleteMany: jest.fn(), create: jest.fn(),
  } as unknown as Model<PasswordResetDocument>;
  const impersonationGrants = {
    findOneAndUpdate: jest.fn(), create: jest.fn(),
  } as unknown as Model<ImpersonationGrantDocument>;
  const appPairingGrants = {
    findOneAndUpdate: jest.fn(), create: jest.fn(),
  } as unknown as Model<AppPairingGrantDocument>;
  const service = new AuthService(
    users, customers, jwt, config, mail, authAttempts, tenants, audit,
    otpModel, resetModel, impersonationGrants, appPairingGrants,
  );
  return {
    service, users, customers, jwt, config, mail, authAttempts, tenants, audit,
    otpModel, resetModel, impersonationGrants, appPairingGrants,
  };
}

describe('AuthService — credenciais de uso único', () => {
  it('duas verificações concorrentes consomem o OTP uma única vez', async () => {
    const { service, otpModel, jwt } = build();
    (otpModel.findOneAndUpdate as jest.Mock)
      .mockResolvedValueOnce({ id: 'otp-1' })
      .mockResolvedValueOnce(null);

    const results = await Promise.allSettled([
      service.verifyOtp('pending', '123456'),
      service.verifyOtp('pending', '123456'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(jwt.signAsync).toHaveBeenCalledTimes(1);
    expect(otpModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ used: false, expiresAt: { $gt: expect.any(Date) } }),
      { $set: { used: true } },
      { new: true },
    );
  });

  it('duas redefinições concorrentes alteram a senha uma única vez', async () => {
    const { service, resetModel, users, authAttempts } = build();
    (resetModel.findOneAndUpdate as jest.Mock)
      .mockResolvedValueOnce({ _id: 'reset-1', adminUserId: { toString: () => USER.id } })
      .mockResolvedValueOnce(null);

    const results = await Promise.allSettled([
      service.resetPassword('one-time-token', 'SenhaNova#123'),
      service.resetPassword('one-time-token', 'SenhaNova#123'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected).toMatchObject({ reason: expect.any(BadRequestException) });
    expect(users.updatePasswordHash).toHaveBeenCalledTimes(1);
    expect(authAttempts.clear).toHaveBeenCalledTimes(1);
    expect(resetModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ used: false, expiresAt: { $gt: expect.any(Date) } }),
      { $set: { used: true } },
      { new: true },
    );
  });

  it('duas trocas concorrentes consomem o grant de impersonação uma única vez', async () => {
    const { service, impersonationGrants, jwt } = build();
    const grant = {
      adminUserId: { toString: () => USER.id },
      impersonatedBy: { toString: () => '507f1f77bcf86cd799439099' },
    };
    (impersonationGrants.findOneAndUpdate as jest.Mock)
      .mockResolvedValueOnce(grant)
      .mockResolvedValueOnce(null);

    const results = await runWithTenant(TENANT, () => Promise.allSettled([
      service.exchangeImpersonation('one-time-code'),
      service.exchangeImpersonation('one-time-code'),
    ]));

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected).toMatchObject({ reason: expect.any(UnauthorizedException) });
    expect(jwt.signAsync).toHaveBeenCalledTimes(1);
    expect(impersonationGrants.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: expect.objectContaining({}),
        used: false,
        expiresAt: { $gt: expect.any(Date) },
      }),
      { $set: { used: true } },
      { new: true },
    );
  });

  it('recusa pending token expirado ou com purpose diferente sem consultar OTP', async () => {
    const { service, jwt, otpModel } = build();
    (jwt.verifyAsync as jest.Mock).mockRejectedValueOnce(new Error('expired'));
    await expect(service.verifyOtp('expired', '123456')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    (jwt.verifyAsync as jest.Mock).mockResolvedValueOnce({ sub: USER.id, purpose: 'access' });
    await expect(service.verifyOtp('wrong-purpose', '123456')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(otpModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('OTP correto não autentica usuário removido', async () => {
    const { service, otpModel, users, jwt } = build();
    (otpModel.findOneAndUpdate as jest.Mock).mockResolvedValue({ id: 'otp-1' });
    (users.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.verifyOtp('pending', '123456')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('impersonação exige tenant resolvido e administrador master existente', async () => {
    const { service, impersonationGrants, users, jwt } = build();
    await expect(service.exchangeImpersonation('code')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(impersonationGrants.findOneAndUpdate).not.toHaveBeenCalled();

    (impersonationGrants.findOneAndUpdate as jest.Mock).mockResolvedValue({
      adminUserId: { toString: () => USER.id },
      impersonatedBy: { toString: () => 'support-id' },
    });
    (users.findById as jest.Mock).mockResolvedValue({ ...USER, role: 'gerente' });
    await expect(
      runWithTenant(TENANT, () => service.exchangeImpersonation('code')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('login válido sem 2FA limpa falhas e emite sessão completa', async () => {
    const { service, authAttempts, jwt } = build();

    const result = await service.loginAdmin({
      email: USER.email, password: 'Senha#123',
    }, '203.0.113.10');

    expect(authAttempts.assertAllowed).toHaveBeenCalled();
    expect(authAttempts.clear).toHaveBeenCalledWith(
      'admin-password', USER.email, '203.0.113.10',
    );
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: USER.id, role: 'master', sessionVersion: 2 }),
      { expiresIn: '1h' },
    );
    expect(result).toMatchObject({ accessToken: 'signed-session' });
  });

  it('login admin usa hash dummy quando usuário não existe', async () => {
    const { service, users, authAttempts, jwt } = build();
    (users.findByEmail as jest.Mock).mockResolvedValue(null);

    await expect(service.loginAdmin({
      email: 'missing@example.com', password: 'Senha#123',
    }, '203.0.113.10')).rejects.toBeInstanceOf(UnauthorizedException);

    expect(authAttempts.recordFailure).toHaveBeenCalledWith(
      'admin-password', 'missing@example.com', '203.0.113.10',
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('login admin inclui locale e usa sessionVersion zero quando ausente', async () => {
    const { service, users, jwt } = build();
    (users.findByEmail as jest.Mock).mockResolvedValue({
      ...USER,
      locale: 'en-US',
      sessionVersion: undefined,
      passwordHash: bcrypt.hashSync('Senha#123', 4),
    });

    await service.loginAdmin({ email: USER.email, password: 'Senha#123' });

    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'en-US', sessionVersion: 0 }),
      { expiresIn: '1h' },
    );
  });

  it('senha inválida registra falha sem emitir sessão', async () => {
    const { service, authAttempts, jwt } = build();

    await expect(service.loginAdmin({
      email: USER.email, password: 'errada',
    })).rejects.toBeInstanceOf(UnauthorizedException);

    expect(authAttempts.recordFailure).toHaveBeenCalledWith(
      'admin-password', USER.email, undefined,
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('2FA persiste somente HMAC do OTP e devolve token limitado', async () => {
    const { service, otpModel, mail, jwt } = build(true);

    const result = await service.loginAdmin({
      email: USER.email, password: 'Senha#123',
    });

    expect(otpModel.deleteMany).toHaveBeenCalled();
    expect(otpModel.create).toHaveBeenCalledWith(expect.objectContaining({
      codeHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      used: false,
      expiresAt: expect.any(Date),
    }));
    const code = (mail.sendOtp as jest.Mock).mock.calls[0][2] as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify((otpModel.create as jest.Mock).mock.calls)).not.toContain(code);
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: USER.id, purpose: '2fa' }),
      { expiresIn: '10m' },
    );
    expect(result).toEqual({ requiresTwoFactor: true, pendingToken: 'signed-session' });
  });

  it('OTP correto reemite sessão com locale e sessionVersion padrão', async () => {
    const { service, otpModel, users, jwt } = build();
    (otpModel.findOneAndUpdate as jest.Mock).mockResolvedValue({ id: 'otp-1' });
    (users.findById as jest.Mock).mockResolvedValue({
      ...USER,
      locale: 'es-419',
      sessionVersion: undefined,
    });

    await service.verifyOtp('pending', '123456');

    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'es-419', sessionVersion: 0 }),
      { expiresIn: '1h' },
    );
  });

  it('reset não enumera conta e só persiste hash quando email pode ser enviado', async () => {
    const missing = build();
    (missing.users.findByEmail as jest.Mock).mockResolvedValue(null);
    await missing.service.requestPasswordReset('missing@example.com', 'https://flora.test');
    expect(missing.resetModel.create).not.toHaveBeenCalled();

    const disabled = build(false, false);
    await disabled.service.requestPasswordReset(USER.email, 'https://flora.test');
    expect(disabled.resetModel.create).not.toHaveBeenCalled();

    const enabled = build();
    await enabled.service.requestPasswordReset(USER.email, 'https://flores.flora.test');
    expect(enabled.resetModel.create).toHaveBeenCalledWith(expect.objectContaining({
      tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      expiresAt: expect.any(Date),
    }));
    const link = (enabled.mail.sendPasswordReset as jest.Mock).mock.calls[0][2] as string;
    const rawToken = new URL(link).searchParams.get('token') as string;
    expect(rawToken).toHaveLength(64);
    expect(JSON.stringify((enabled.resetModel.create as jest.Mock).mock.calls)).not.toContain(rawToken);
  });

  it('cria grant curto de impersonação com hash e auditoria', async () => {
    const { service, impersonationGrants, audit } = build();
    const actor = {
      sub: '507f1f77bcf86cd799439099', email: 'support@example.com',
      name: 'Support', role: 'superadmin' as const,
    };

    const result = await service.impersonate(TENANT.tenantId, actor, '203.0.113.1');

    expect(impersonationGrants.create).toHaveBeenCalledWith(expect.objectContaining({
      codeHash: expect.stringMatching(/^[a-f0-9]{64}$/), used: false,
      expiresAt: expect.any(Date),
    }));
    expect(JSON.stringify((impersonationGrants.create as jest.Mock).mock.calls))
      .not.toContain(result.code);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'support.impersonate', entityId: TENANT.tenantId,
    }));
    expect(result.storeUrl).toBe('https://flores.flora.test');
  });

  it('impersonação recusa loja inexistente', async () => {
    const { service, tenants, users, impersonationGrants } = build();
    (tenants.findById as jest.Mock).mockResolvedValue(null);
    const actor = {
      sub: '507f1f77bcf86cd799439099', email: 'support@example.com',
      name: 'Support', role: 'superadmin' as const,
    };

    await expect(service.impersonate(TENANT.tenantId, actor)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(users.findAllByTenant).not.toHaveBeenCalled();
    expect(impersonationGrants.create).not.toHaveBeenCalled();
  });

  it('impersonação usa domínio customizado quando presente', async () => {
    const { service, tenants } = build();
    (tenants.findById as jest.Mock).mockResolvedValue({
      id: TENANT.tenantId,
      slug: TENANT.slug,
      customDomain: 'flores.example.com',
    });
    const actor = {
      sub: '507f1f77bcf86cd799439099', email: 'support@example.com',
      name: 'Support', role: 'superadmin' as const,
    };

    const result = await service.impersonate(TENANT.tenantId, actor);

    expect(result.storeUrl).toBe('https://flores.example.com');
  });

  it('impersonação usa domínio padrão da plataforma quando config não define um', async () => {
    const { service, config } = build();
    (config.get as jest.Mock).mockImplementation((key: string) => ({
      twoFactorEnabled: false,
      authSecret: 'auth-secret-tests',
      jwtAdminExpiresIn: '1h',
      jwtCustomerExpiresIn: '30d',
    })[key]);
    const actor = {
      sub: '507f1f77bcf86cd799439099', email: 'support@example.com',
      name: 'Support', role: 'superadmin' as const,
    };

    const result = await service.impersonate(TENANT.tenantId, actor);

    expect(result.storeUrl).toBe('https://flores.floruna.com.br');
  });

  it('recusa subir em produção com 2FA exigido sem SMTP configurado', () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(() => build(true, false)).toThrow(
        'TWO_FACTOR_ENABLED=true exige SMTP_HOST em produção. Configure SMTP ou desabilite 2FA conscientemente.',
      );
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  it('desliga 2FA sem travar o boot quando falta SMTP fora de produção', async () => {
    const { service, jwt } = build(true, false);

    const result = await service.loginAdmin({
      email: USER.email, password: 'Senha#123',
    });

    expect(result).toMatchObject({ accessToken: 'signed-session' });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: USER.id }),
      { expiresIn: '1h' },
    );
  });

  it('cadastro de cliente já retorna sessão autenticada', async () => {
    const { service, customers, jwt } = build();
    (customers.register as jest.Mock).mockResolvedValue({
      id: 'cust-1', name: 'Bia', email: 'bia@example.com', tenantId: TENANT.tenantId,
    });
    const dto = { name: 'Bia', email: 'bia@example.com', password: 'Senha#123' };

    const result = await service.registerCustomer(dto);

    expect(customers.register).toHaveBeenCalledWith(dto);
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 'cust-1', role: 'customer', tenantId: TENANT.tenantId }),
      { expiresIn: '30d' },
    );
    expect(result).toMatchObject({ accessToken: 'signed-session' });
  });

  it('login de cliente válido limpa tentativas e emite sessão', async () => {
    const { service, customers, authAttempts, jwt } = build();
    (customers.findByEmail as jest.Mock).mockResolvedValue({
      id: 'cust-1', name: 'Bia', email: 'bia@example.com',
      tenantId: TENANT.tenantId, passwordHash: bcrypt.hashSync('Senha#123', 4),
    });

    const result = await service.loginCustomer(
      { email: 'bia@example.com', password: 'Senha#123' }, '203.0.113.5',
    );

    expect(authAttempts.clear).toHaveBeenCalledWith(
      'customer-password', 'bia@example.com', '203.0.113.5',
    );
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 'cust-1', role: 'customer' }),
      { expiresIn: '30d' },
    );
    expect(result).toMatchObject({ accessToken: 'signed-session' });
  });

  it('login de cliente com senha incorreta registra falha sem emitir sessão', async () => {
    const { service, customers, authAttempts, jwt } = build();
    (customers.findByEmail as jest.Mock).mockResolvedValue(undefined);

    await expect(service.loginCustomer(
      { email: 'nope@example.com', password: 'errada' },
    )).rejects.toBeInstanceOf(UnauthorizedException);

    expect(authAttempts.recordFailure).toHaveBeenCalledWith(
      'customer-password', 'nope@example.com', undefined,
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('revoga sessões de administrador existente e recusa usuário inexistente', async () => {
    const { service, users } = build();

    await expect(service.revokeAdminSessions(USER.id)).resolves.toBeUndefined();

    (users.revokeSessions as jest.Mock).mockResolvedValue(false);
    await expect(service.revokeAdminSessions(USER.id)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('recusa impersonação quando a loja não tem administrador master', async () => {
    const { service, users, impersonationGrants } = build();
    (users.findAllByTenant as jest.Mock).mockResolvedValue([{ ...USER, role: 'gerente' }]);
    const actor = {
      sub: '507f1f77bcf86cd799439099', email: 'support@example.com',
      name: 'Support', role: 'superadmin' as const,
    };

    await expect(service.impersonate(TENANT.tenantId, actor)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(impersonationGrants.create).not.toHaveBeenCalled();
  });

  it('troca grant de impersonação usando sessionVersion padrão', async () => {
    const { service, impersonationGrants, users, jwt } = build();
    (impersonationGrants.findOneAndUpdate as jest.Mock).mockResolvedValue({
      adminUserId: { toString: () => USER.id },
      impersonatedBy: { toString: () => '507f1f77bcf86cd799439099' },
    });
    (users.findById as jest.Mock).mockResolvedValue({
      ...USER,
      sessionVersion: undefined,
    });

    await runWithTenant(TENANT, () => service.exchangeImpersonation('code'));

    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sessionVersion: 0, impersonatedBy: '507f1f77bcf86cd799439099' }),
      { expiresIn: '15m' },
    );
  });

  it('reemite sessão admin com locale atual e recusa usuário removido', async () => {
    const { service, users, jwt } = build();
    (users.findById as jest.Mock).mockResolvedValue({
      ...USER,
      locale: 'en-US',
      sessionVersion: undefined,
    });

    await service.reissueAdminSession(USER.id);

    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'en-US', sessionVersion: 0 }),
      { expiresIn: '1h' },
    );

    (users.findById as jest.Mock).mockResolvedValue(null);
    await expect(service.reissueAdminSession(USER.id)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('AuthService — QR code do app móvel', () => {
  const SESSION = {
    sub: USER.id, email: USER.email, name: USER.name, role: 'master' as const,
    tenantId: TENANT.tenantId, sessionVersion: 2,
  };

  it('gera grant de uso único com hash, na loja da sessão, e audita', async () => {
    const { service, appPairingGrants, audit } = build();
    const { code, expiresAt } = await runWithTenant(TENANT, () => service.createAppPairing(SESSION, '1.2.3.4'));

    expect(code).toMatch(/^[a-f0-9]{64}$/);
    expect(Date.parse(expiresAt) - Date.now()).toBeLessThanOrEqual(2 * 60 * 1000);
    const created = (appPairingGrants.create as jest.Mock).mock.calls[0][0];
    expect(created.codeHash).not.toBe(code);
    expect(created.tenantId.toString()).toBe(TENANT.tenantId);
    expect(created.sessionVersion).toBe(2);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.app_pairing' }));
  });

  it('recusa gerar fora da loja da sessão ou em sessão de suporte', async () => {
    const { service } = build();
    await expect(runWithTenant(TENANT, () =>
      service.createAppPairing({ ...SESSION, tenantId: '507f1f77bcf86cd799439099' }),
    )).rejects.toThrow('própria loja');
    await expect(runWithTenant(TENANT, () =>
      service.createAppPairing({ ...SESSION, impersonatedBy: '507f1f77bcf86cd799439013' }),
    )).rejects.toThrow('suporte');
  });

  it('troca o grant pela sessão do painel uma única vez', async () => {
    const { service, appPairingGrants, jwt } = build();
    (appPairingGrants.findOneAndUpdate as jest.Mock)
      .mockResolvedValueOnce({ adminUserId: USER._id, sessionVersion: 2 })
      .mockResolvedValueOnce(null);

    const results = await Promise.allSettled([
      runWithTenant(TENANT, () => service.exchangeAppPairing('a'.repeat(64))),
      runWithTenant(TENANT, () => service.exchangeAppPairing('a'.repeat(64))),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: USER.id, role: 'master', tenantId: TENANT.tenantId }),
      { expiresIn: '1h' },
    );
    expect(appPairingGrants.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ used: false, expiresAt: { $gt: expect.any(Date) } }),
      { $set: { used: true } },
      { new: true },
    );
  });

  it('sessões revogadas depois de gerar o QR invalidam o grant', async () => {
    const { service, appPairingGrants } = build();
    (appPairingGrants.findOneAndUpdate as jest.Mock).mockResolvedValueOnce({
      adminUserId: USER._id, sessionVersion: 1,
    });
    await expect(runWithTenant(TENANT, () => service.exchangeAppPairing('a'.repeat(64))))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('grant do login pós-cadastro: guarda só o hash, vale 2 min e é da loja/usuário', async () => {
    const { service, appPairingGrants } = build();
    const code = await service.createSignupLoginGrant(TENANT.tenantId, { id: USER.id, sessionVersion: 3 });

    expect(code).toMatch(/^[a-f\d]{64}$/i);
    const saved = (appPairingGrants.create as jest.Mock).mock.calls[0][0];
    expect(saved.codeHash).not.toBe(code);
    expect(saved).toMatchObject({ sessionVersion: 3, used: false });
    expect(String(saved.tenantId)).toBe(TENANT.tenantId);
    expect(String(saved.adminUserId)).toBe(USER.id);
    expect(saved.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(2 * 60 * 1000);
    expect(saved.expiresAt.getTime() - Date.now()).toBeGreaterThan(60 * 1000);
  });

  it('troca exige loja resolvida', async () => {
    const { service } = build();
    await expect(service.exchangeAppPairing('a'.repeat(64))).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
