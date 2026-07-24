const UNSAFE_TRUST_PROXY_VALUES = new Set(['true', '*', 'all']);

/**
 * Express aceita nomes de sub-redes (`loopback`, `linklocal`, `uniquelocal`)
 * e CIDRs. Recusamos o atalho booleano `true`, que confiaria numa cadeia XFF
 * de tamanho arbitrário controlável pelo cliente.
 */
export function parseTrustedProxies(value: string): string[] {
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (
    entries.length === 0 ||
    entries.some((entry) => UNSAFE_TRUST_PROXY_VALUES.has(entry.toLowerCase()))
  ) {
    throw new Error(
      'TRUST_PROXY deve listar proxies/sub-redes explícitos e não pode ser true, all ou *.',
    );
  }

  return entries;
}
