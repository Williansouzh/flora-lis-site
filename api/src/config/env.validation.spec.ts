import { envValidationSchema } from './env.validation';

describe('envValidationSchema', () => {
  const productionEnv = {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://localhost/flora-lis',
    AUTH_SECRET: 'a'.repeat(32),
    TWO_FACTOR_ENABLED: 'false',
  };

  it('aceita SETTINGS_ENCRYPTION_KEY de exatamente 32 bytes', () => {
    const result = envValidationSchema.validate({
      ...productionEnv,
      SETTINGS_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    });

    expect(result.error).toBeUndefined();
  });

  it('recusa base64 válido que não tenha exatamente 32 bytes', () => {
    const result = envValidationSchema.validate({
      ...productionEnv,
      SETTINGS_ENCRYPTION_KEY: Buffer.alloc(35, 1).toString('base64'),
    });

    expect(result.error?.message).toContain(
      'SETTINGS_ENCRYPTION_KEY deve ser base64 de exatamente 32 bytes.',
    );
  });

  it('recusa 2FA sem SMTP em produção', () => {
    const result = envValidationSchema.validate({
      ...productionEnv,
      SETTINGS_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
      TWO_FACTOR_ENABLED: 'true',
      SMTP_HOST: '',
    });

    expect(result.error?.message).toContain(
      'TWO_FACTOR_ENABLED=true exige SMTP_HOST em produção.',
    );
  });

  it('permite SMTP ausente quando 2FA está desabilitado', () => {
    const result = envValidationSchema.validate({
      ...productionEnv,
      SETTINGS_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
      TWO_FACTOR_ENABLED: 'false',
      SMTP_HOST: '',
    });

    expect(result.error).toBeUndefined();
  });
});
