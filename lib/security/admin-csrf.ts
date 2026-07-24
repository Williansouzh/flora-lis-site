export const ADMIN_CSRF_COOKIE = 'flora_admin_csrf'
export const ADMIN_CSRF_HEADER = 'x-flora-csrf'
export const ADMIN_CSRF_MAX_AGE = 60 * 60 * 8

export function createAdminCsrfToken(): string {
  return crypto.randomUUID().replaceAll('-', '')
}
