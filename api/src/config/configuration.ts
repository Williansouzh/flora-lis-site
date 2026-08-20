/**
 * Mapeia as variáveis de ambiente (já validadas) para um objeto tipado,
 * consumido via ConfigService em toda a aplicação.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  mongoUri: string;
  authSecret: string;
  settingsEncryptionKey: string | undefined;
  settingsEncryptionPreviousKeys: string;
  jwtAdminExpiresIn: string;
  jwtCustomerExpiresIn: string;
  corsOrigin: string;
  trustedProxies: string;
  frontendUrl: string;
  seedAdminEmail: string;
  seedAdminPassword: string;
  giftCardPrice: number;
  // Email / SMTP
  smtpHost: string | undefined;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string | undefined;
  smtpPass: string | undefined;
  smtpFrom: string;
  // 2FA
  twoFactorEnabled: boolean;
  // AWS S3
  s3Bucket: string | undefined;
  s3Region: string;
  s3AccessKey: string | undefined;
  s3SecretKey: string | undefined;
  // SaaS multi-tenant
  platformDomain: string;
  defaultTenantSlug: string;
  defaultTenantName: string;
  /** URL pública da API (para webhooks de gateway). Vazio = sem notification_url. */
  apiPublicUrl: string;
  // Billing da plataforma (assinatura das lojas)
  platformMpAccessToken: string | undefined;
  essentialPlanPrice: number;
  proPlanPrice: number;
  completePlanPrice: number;
  // Superadmin da plataforma (criado no boot quando definido)
  superadminEmail: string | undefined;
  superadminPassword: string | undefined;
  /**
   * Redis (opcional). Sem ele, o cache de tenant continua em memória por
   * réplica — correto para instância única. Com múltiplas réplicas, habilita a
   * propagação de invalidação de cache entre elas via pub/sub.
   */
  redisUrl: string;
  fiscalProviderUrl: string;
  fiscalProviderToken: string | undefined;
  /**
   * Credencial máquina-a-máquina dos serviços de canal (WhatsApp). Vazio =
   * nenhuma rota interna aceita chamada de serviço — o canal fica fechado.
   */
  channelServiceToken: string | undefined;
  /** Token anterior, aceito durante a rotação. Vazio = sem rotação em curso. */
  channelServiceTokenPrevious: string | undefined;
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '4000', 10),
  mongoUri: process.env.MONGODB_URI as string,
  authSecret: process.env.AUTH_SECRET as string,
  settingsEncryptionKey: process.env.SETTINGS_ENCRYPTION_KEY,
  settingsEncryptionPreviousKeys:
    process.env.SETTINGS_ENCRYPTION_PREVIOUS_KEYS ?? '',
  jwtAdminExpiresIn: process.env.JWT_ADMIN_EXPIRES_IN ?? '8h',
  jwtCustomerExpiresIn: process.env.JWT_CUSTOMER_EXPIRES_IN ?? '7d',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  trustedProxies:
    process.env.TRUST_PROXY ?? 'loopback,linklocal,uniquelocal',
  frontendUrl: process.env.FRONTEND_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@floraelis.com.br',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'flora2026-local',
  giftCardPrice: parseInt(process.env.GIFT_CARD_PRICE ?? '590', 10),
  // Email
  smtpHost: process.env.SMTP_HOST,
  smtpPort: parseInt(process.env.SMTP_PORT ?? '587', 10),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM ?? 'Flora & Lis <noreply@floraelis.com.br>',
  // 2FA
  twoFactorEnabled: process.env.TWO_FACTOR_ENABLED !== 'false',
  // S3
  s3Bucket: process.env.S3_BUCKET,
  s3Region: process.env.S3_REGION ?? 'us-east-1',
  s3AccessKey: process.env.AWS_ACCESS_KEY_ID,
  s3SecretKey: process.env.AWS_SECRET_ACCESS_KEY,
  // SaaS multi-tenant
  platformDomain: process.env.PLATFORM_DOMAIN ?? 'floraelis.com.br',
  defaultTenantSlug: process.env.DEFAULT_TENANT_SLUG ?? 'flora-lis',
  defaultTenantName: process.env.DEFAULT_TENANT_NAME ?? 'Flora & Lis',
  apiPublicUrl: process.env.API_PUBLIC_URL ?? '',
  // Billing da plataforma
  platformMpAccessToken: process.env.PLATFORM_MP_ACCESS_TOKEN,
  essentialPlanPrice: parseInt(process.env.ESSENTIAL_PLAN_PRICE ?? '7900', 10),
  proPlanPrice: parseInt(process.env.PRO_PLAN_PRICE ?? '14900', 10),
  completePlanPrice: parseInt(process.env.COMPLETE_PLAN_PRICE ?? '24900', 10),
  // Superadmin
  superadminEmail: process.env.SUPERADMIN_EMAIL,
  superadminPassword: process.env.SUPERADMIN_PASSWORD,
  // Redis (opcional)
  redisUrl: process.env.REDIS_URL ?? '',
  fiscalProviderUrl: process.env.FISCAL_PROVIDER_URL ?? '',
  fiscalProviderToken: process.env.FISCAL_PROVIDER_TOKEN,
  channelServiceToken: process.env.CHANNEL_SERVICE_TOKEN,
  channelServiceTokenPrevious: process.env.CHANNEL_SERVICE_TOKEN_PREVIOUS,
});
