import { generateOpaqueToken, hashOpaqueToken, hashOtp, passwordResetUrl } from './auth-credential-tokens';

describe('auth credential tokens', () => {
  it('generates entropy with the requested byte length', () => {
    expect(generateOpaqueToken()).toMatch(/^[a-f0-9]{64}$/);
    expect(generateOpaqueToken(16)).toMatch(/^[a-f0-9]{32}$/);
    expect(generateOpaqueToken()).not.toBe(generateOpaqueToken());
  });

  it('creates deterministic one-way SHA-256 token hashes', () => {
    expect(hashOpaqueToken('secret')).toMatch(/^[a-f0-9]{64}$/);
    expect(hashOpaqueToken('secret')).toBe(hashOpaqueToken('secret'));
    expect(hashOpaqueToken('secret')).not.toContain('secret');
  });

  it('binds OTP hashes to secret, user and code', () => {
    const hash = hashOtp('key', 'user-a', '123456');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashOtp('key', 'user-a', '123456')).toBe(hash);
    expect(hashOtp('key', 'user-b', '123456')).not.toBe(hash);
    expect(hashOtp('other', 'user-a', '123456')).not.toBe(hash);
  });

  it('constructs an encoded reset URL without inheriting an unsafe path/query', () => {
    expect(passwordResetUrl('https://loja.test/old?admin=true', 'token&role=master')).toBe(
      'https://loja.test/admin/recuperar-senha?token=token%26role%3Dmaster',
    );
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://loja.test'])(
    'rejects unsafe reset base %s', (base) => expect(() => passwordResetUrl(base, 'token')).toThrow('HTTP(S)'),
  );
});
