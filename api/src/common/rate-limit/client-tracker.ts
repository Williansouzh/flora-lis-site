import { currentTenantId } from 'src/common/tenant-context';

/**
 * `req.ip` é calculado pelo Express a partir da cadeia de proxies configurada
 * no bootstrap. Nunca lemos X-Forwarded-For diretamente aqui.
 */
export function rateLimitTracker(request: { ip?: string }): string {
  const tenant = currentTenantId() ?? 'platform';
  return `${tenant}:${normalizeClientIp(request.ip)}`;
}

export function normalizeClientIp(ip: string | undefined): string {
  const value = (ip ?? 'unknown').trim().toLowerCase();
  const normalized = value.startsWith('::ffff:') ? value.slice(7) : value;
  // Evita cardinalidade inesperada caso um adapter não-Express entregue lixo.
  return normalized.length > 64 ? normalized.slice(0, 64) : normalized;
}
