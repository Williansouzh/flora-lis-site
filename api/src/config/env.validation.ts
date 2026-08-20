import * as Joi from 'joi';

const AES_256_KEY_BASE64 = /^[A-Za-z0-9+/]{43}=$/;
const AES_256_KEY_LIST_BASE64 =
  /^(?:[A-Za-z0-9+/]{43}=)(?:,(?:[A-Za-z0-9+/]{43}=))*$/;

/**
 * Validação das variáveis de ambiente no boot (fail-fast).
 * Se algo essencial faltar em produção, a API nem sobe — evita rodar com
 * segredo fraco ou sem banco.
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(4000),
  MONGODB_URI: Joi.string().uri({ scheme: ['mongodb', 'mongodb+srv'] }).required(),
  AUTH_SECRET: Joi.string().min(32).required().messages({
    'string.min': 'AUTH_SECRET deve ter no mínimo 32 caracteres.',
  }),
  SETTINGS_ENCRYPTION_KEY: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().pattern(AES_256_KEY_BASE64).required().messages({
      'string.pattern.base':
        'SETTINGS_ENCRYPTION_KEY deve ser base64 de exatamente 32 bytes.',
    }),
    otherwise: Joi.string()
      .pattern(AES_256_KEY_BASE64)
      .allow('')
      .optional(),
  }),
  SETTINGS_ENCRYPTION_PREVIOUS_KEYS: Joi.string()
    .pattern(AES_256_KEY_LIST_BASE64)
    .allow('')
    .optional(),
  JWT_ADMIN_EXPIRES_IN: Joi.string().default('8h'),
  JWT_CUSTOMER_EXPIRES_IN: Joi.string().default('7d'),
  CORS_ORIGIN: Joi.string().default('http://localhost:3000'),
  TRUST_PROXY: Joi.string()
    .custom((value: string, helpers) => {
      const entries = value
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean);
      if (
        entries.length === 0 ||
        entries.some((entry) => ['true', '*', 'all'].includes(entry))
      ) {
        return helpers.error('any.invalid');
      }
      return value;
    })
    .default('loopback,linklocal,uniquelocal')
    .messages({
      'any.invalid':
        'TRUST_PROXY deve listar proxies/sub-redes explícitos; true, all e * são inseguros.',
    }),
  SEED_ADMIN_EMAIL: Joi.string().email().default('admin@floraelis.com.br'),
  SEED_ADMIN_PASSWORD: Joi.string().min(12).default('flora2026-local'),
  // A chave Pix é POR LOJA (Settings do tenant) — não existe chave global:
  // um Pix global faria o pagamento cair na conta da plataforma.
  GIFT_CARD_PRICE: Joi.number().integer().min(0).default(590),
  FRONTEND_URL: Joi.string().allow('').optional(),
  // Email é opcional somente com 2FA desligado. Em produção, habilitar 2FA sem
  // transporte deixaria todos os administradores presos na etapa do OTP.
  SMTP_HOST: Joi.alternatives().conditional('NODE_ENV', {
    is: 'production',
    then: Joi.alternatives().conditional('TWO_FACTOR_ENABLED', {
      is: 'true',
      then: Joi.string().min(1).required().messages({
        'any.required':
          'TWO_FACTOR_ENABLED=true exige SMTP_HOST em produção.',
        'string.empty':
          'TWO_FACTOR_ENABLED=true exige SMTP_HOST em produção.',
      }),
      otherwise: Joi.string().allow('').optional(),
    }),
    otherwise: Joi.string().allow('').optional(),
  }),
  SMTP_PORT: Joi.number().default(587),
  SMTP_SECURE: Joi.string().valid('true', 'false').default('false'),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASS: Joi.string().allow('').optional(),
  SMTP_FROM: Joi.string().allow('').optional(),
  // 2FA (desabilitar: TWO_FACTOR_ENABLED=false)
  TWO_FACTOR_ENABLED: Joi.string().valid('true', 'false').default('true'),
  // S3 (todos opcionais — sem S3_BUCKET usa armazenamento local)
  S3_BUCKET: Joi.string().allow('').optional(),
  S3_REGION: Joi.string().default('us-east-1'),
  AWS_ACCESS_KEY_ID: Joi.string().allow('').optional(),
  AWS_SECRET_ACCESS_KEY: Joi.string().allow('').optional(),
  // Sentry
  SENTRY_DSN: Joi.string().allow('').optional(),
  // SaaS multi-tenant
  PLATFORM_DOMAIN: Joi.string().hostname().default('floraelis.com.br'),
  DEFAULT_TENANT_SLUG: Joi.string()
    .pattern(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/)
    .default('flora-lis'),
  DEFAULT_TENANT_NAME: Joi.string().default('Flora & Lis'),
  API_PUBLIC_URL: Joi.string().uri().allow('').optional(),
  // Billing da plataforma (assinatura Mercado Pago das lojas)
  PLATFORM_MP_ACCESS_TOKEN: Joi.string().allow('').optional(),
  ESSENTIAL_PLAN_PRICE: Joi.number().integer().min(0).default(7900),
  PRO_PLAN_PRICE: Joi.number().integer().min(0).default(14900),
  COMPLETE_PLAN_PRICE: Joi.number().integer().min(0).default(24900),
  // Superadmin da plataforma (os dois juntos criam o usuário no boot)
  SUPERADMIN_EMAIL: Joi.string().email().allow('').optional(),
  SUPERADMIN_PASSWORD: Joi.string().min(15).allow('').optional(),
  // Redis (opcional — habilita invalidação de cache entre réplicas)
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .allow('')
    .optional(),
  FISCAL_PROVIDER_URL: Joi.string().uri().allow('').optional(),
  FISCAL_PROVIDER_TOKEN: Joi.string().allow('').optional(),
  // Credencial de serviço dos canais (WhatsApp). Curta demais é o mesmo que
  // não ter: exigimos 32 caracteres quando definida.
  CHANNEL_SERVICE_TOKEN: Joi.string().min(32).allow('').optional(),
  CHANNEL_SERVICE_TOKEN_PREVIOUS: Joi.string().min(32).allow('').optional(),
});
