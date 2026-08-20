import { assertPublicHttpsUrl } from './webhook-url';

describe('assertPublicHttpsUrl', () => {
  it('aceita endpoint público em HTTPS', () => {
    expect(
      assertPublicHttpsUrl('https://parceiro.example.com/hook').hostname,
    ).toBe('parceiro.example.com');
  });

  it.each([
    ['http://parceiro.example.com/hook', 'HTTPS'],
    ['https://user:senha@parceiro.example.com/hook', 'credenciais'],
    ['não é url', 'inválida'],
  ])('recusa %s', (url, motivo) => {
    expect(() => assertPublicHttpsUrl(url)).toThrow(new RegExp(motivo, 'i'));
  });

  it.each([
    'https://localhost/hook',
    'https://127.0.0.1/hook',
    'https://10.0.0.5/hook',
    'https://192.168.1.10/hook',
    'https://172.16.9.9/hook',
    // Metadados da nuvem: o alvo clássico de SSRF.
    'https://169.254.169.254/latest/meta-data',
    'https://metadata.google.internal/computeMetadata',
    'https://banco.internal/hook',
    'https://[fd00::1]/hook',
    'https://[fe80::1]/hook',
  ])('recusa endereço privado %s', (url) => {
    expect(() => assertPublicHttpsUrl(url)).toThrow(/privado/i);
  });
});
