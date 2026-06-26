import * as Joi from 'joi';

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
  JWT_ADMIN_EXPIRES_IN: Joi.string().default('8h'),
  JWT_CUSTOMER_EXPIRES_IN: Joi.string().default('7d'),
  CORS_ORIGIN: Joi.string().default('http://localhost:3000'),
  SEED_ADMIN_EMAIL: Joi.string().email().default('admin@floraelis.com.br'),
  SEED_ADMIN_PASSWORD: Joi.string().min(6).default('flora2026'),
  PIX_KEY: Joi.string().default('contato@floraelis.com.br'),
  PIX_MERCHANT_NAME: Joi.string().max(25).default('Flora e Lis'),
  PIX_MERCHANT_CITY: Joi.string().max(15).default('SAO PAULO'),
  GIFT_CARD_PRICE: Joi.number().integer().min(0).default(590),
});
