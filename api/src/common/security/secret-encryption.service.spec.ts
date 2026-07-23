import { ConfigService } from '@nestjs/config';
import {
  SecretDecryptionError,
  SecretEncryptionService,
} from './secret-encryption.service';

const KEY_ONE = Buffer.alloc(32, 1).toString('base64');
const KEY_TWO = Buffer.alloc(32, 2).toString('base64');

function service(values: Record<string, string>): SecretEncryptionService {
  return new SecretEncryptionService({
    get: (key: string) => values[key],
  } as ConfigService);
}

describe('SecretEncryptionService', () => {
  it('cifra e decifra sem armazenar o plaintext', () => {
    const encryption = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });
    const encrypted = encryption.encrypt('APP_USR-super-secret', 'tenant:a');

    expect(encrypted).toMatch(/^enc:v1:/);
    expect(encrypted).not.toContain('APP_USR-super-secret');
    expect(encryption.decrypt(encrypted, 'tenant:a')).toEqual({
      plaintext: 'APP_USR-super-secret',
      encrypted: true,
      usesCurrentKey: true,
    });
  });

  it('rejeita ciphertext copiado para outro contexto', () => {
    const encryption = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });
    const encrypted = encryption.encrypt('secret', 'tenant:a');

    expect(() => encryption.decrypt(encrypted, 'tenant:b')).toThrow(
      SecretDecryptionError,
    );
  });

  it('lê a chave anterior e sinaliza recifragem', () => {
    const previous = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });
    const encrypted = previous.encrypt('secret', 'tenant:a');
    const rotated = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_TWO,
      settingsEncryptionPreviousKeys: KEY_ONE,
    });

    expect(rotated.decrypt(encrypted, 'tenant:a')).toEqual({
      plaintext: 'secret',
      encrypted: true,
      usesCurrentKey: false,
    });
  });

  it('falha no boot de produção sem chave independente', () => {
    expect(() =>
      service({ nodeEnv: 'production', authSecret: 'not-used' }),
    ).toThrow(/SETTINGS_ENCRYPTION_KEY/);
  });
});
