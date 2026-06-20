import type { AdminUser } from '@/types/user'

/**
 * Usuário administrador semente.
 * Credenciais de desenvolvimento:
 *   e-mail: admin@floraelis.com.br
 *   senha:  flora2026
 * A senha é armazenada apenas como hash bcrypt — nunca em texto puro.
 */
export const adminUsersSeed: AdminUser[] = [
  {
    id: 'user_001',
    name: 'Lis Andrade',
    email: 'admin@floraelis.com.br',
    passwordHash: '$2b$10$e3rjkHCGwZ92RKc2yQw24uVMn4AZ3ylOxrqvWExDvY.p6kG1JKW4C',
    role: 'master',
    createdAt: '2025-01-01T12:00:00.000Z',
  },
]
