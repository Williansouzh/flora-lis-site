/**
 * Mapeia as variáveis de ambiente (já validadas) para um objeto tipado,
 * consumido via ConfigService em toda a aplicação.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  mongoUri: string;
  authSecret: string;
  jwtAdminExpiresIn: string;
  jwtCustomerExpiresIn: string;
  corsOrigin: string;
  seedAdminEmail: string;
  seedAdminPassword: string;
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '4000', 10),
  mongoUri: process.env.MONGODB_URI as string,
  authSecret: process.env.AUTH_SECRET as string,
  jwtAdminExpiresIn: process.env.JWT_ADMIN_EXPIRES_IN ?? '8h',
  jwtCustomerExpiresIn: process.env.JWT_CUSTOMER_EXPIRES_IN ?? '7d',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@floraelis.com.br',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'flora2026',
});
