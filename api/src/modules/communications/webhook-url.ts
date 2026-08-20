import { BadRequestException } from '@nestjs/common';

/**
 * Endereços que um webhook nunca pode alcançar.
 *
 * A URL é escrita por quem administra a loja, mas quem faz a requisição é o
 * servidor — apontá-la para `169.254.169.254` ou para um IP interno é pedir
 * que a API leia a rede privada por procuração (SSRF). A checagem é por
 * literal de IP e nome óbvio; DNS que resolve para IP privado depois é risco
 * residual conhecido, mitigado pelo HTTPS obrigatório e pelo timeout curto.
 */
const PRIVATE_V4 =
  /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  '::1',
  '[::1]',
  'metadata.google.internal',
]);

export function assertPublicHttpsUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException('URL de webhook inválida.');
  }
  if (url.protocol !== 'https:') {
    throw new BadRequestException('O webhook deve usar HTTPS.');
  }
  if (url.username || url.password) {
    throw new BadRequestException('Não use credenciais na URL do webhook.');
  }
  const host = url.hostname.toLowerCase();
  if (
    BLOCKED_HOSTS.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    PRIVATE_V4.test(host) ||
    // IPv6 unique-local (fc00::/7) e link-local (fe80::/10), com ou sem colchetes.
    /^\[?f[cd]/.test(host) ||
    /^\[?fe[89ab]/.test(host)
  ) {
    throw new BadRequestException('Endereço privado não é permitido.');
  }
  return url;
}
