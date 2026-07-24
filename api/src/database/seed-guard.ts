const DEMO_EMAILS = new Set(['admin@floraelis.com.br']);
const DEMO_PASSWORDS = new Set(['flora2026', 'cliente123']);

/**
 * O seed apaga e recria dados de demonstração. Em produção, falha salvo se o
 * operador habilitar conscientemente a execução e fornecer credenciais
 * não-demo.
 */
export function assertProductionSeedIsExplicit(
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (env.NODE_ENV !== 'production') return;

  if (env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error(
      'Seed bloqueado em produção. Defina ALLOW_PRODUCTION_SEED=true apenas para esta execução.',
    );
  }

  const email = env.SEED_ADMIN_EMAIL?.trim();
  const password = env.SEED_ADMIN_PASSWORD ?? '';
  if (
    !email ||
    email.toLowerCase().endsWith('.test') ||
    DEMO_EMAILS.has(email.toLowerCase())
  ) {
    throw new Error(
      'SEED_ADMIN_EMAIL deve ser explícito e diferente da conta demo em produção.',
    );
  }
  if (
    password.length < 16 ||
    /(change|replace|example|password|senha)/i.test(password) ||
    DEMO_PASSWORDS.has(password.toLowerCase())
  ) {
    throw new Error(
      'SEED_ADMIN_PASSWORD deve ter ao menos 16 caracteres e não pode ser uma senha demo.',
    );
  }
}
