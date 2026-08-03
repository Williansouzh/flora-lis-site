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
  it('usa uma chave derivada somente fora de produção', () => {
    const first = service({ authSecret: 'local-secret' });
    const second = service({
      nodeEnv: 'development',
      authSecret: 'local-secret',
    });
    const encrypted = first.encrypt('credential', 'tenant:a');

    expect(second.decrypt(encrypted, 'tenant:a')).toMatchObject({
      plaintext: 'credential',
      usesCurrentKey: true,
    });
  });

  it('preserva valores vazios sem criar ciphertext', () => {
    const encryption = service({ authSecret: 'local-secret' });

    expect(encryption.encrypt('', 'tenant:a')).toBe('');
    expect(encryption.decrypt('', 'tenant:a')).toEqual({
      plaintext: '',
      encrypted: false,
      usesCurrentKey: true,
    });
  });

  it('identifica plaintext legado para migração', () => {
    const encryption = service({ authSecret: 'local-secret' });

    expect(encryption.decrypt('legacy-secret', 'tenant:a')).toEqual({
      plaintext: 'legacy-secret',
      encrypted: false,
      usesCurrentKey: false,
    });
  });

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

  it('normaliza a lista de chaves anteriores', () => {
    const previous = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });
    const encrypted = previous.encrypt('secret', 'tenant:a');
    const rotated = service({
      nodeEnv: 'production',
      settingsEncryptionKey: `  ${KEY_TWO}  `,
      settingsEncryptionPreviousKeys: ` , ${KEY_ONE},, `,
    });

    expect(rotated.decrypt(encrypted, 'tenant:a').plaintext).toBe('secret');
  });

  it.each([
    ['versão desconhecida', 'enc:v2:key:iv:tag:ciphertext'],
    ['key id ausente', 'enc:v1::iv:tag:ciphertext'],
    ['iv ausente', 'enc:v1:key::tag:ciphertext'],
    ['tag ausente', 'enc:v1:key:iv::ciphertext'],
    ['ciphertext ausente', 'enc:v1:key:iv:tag:'],
  ])('rejeita envelope malformado com %s', (_label, value) => {
    const encryption = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });

    expect(() => encryption.decrypt(value, 'tenant:a')).toThrow(
      SecretDecryptionError,
    );
  });

  it('rejeita key id que não pertence ao keyring', () => {
    const encryption = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });
    const foreign = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_TWO,
    }).encrypt('secret', 'tenant:a');

    expect(() => encryption.decrypt(foreign, 'tenant:a')).toThrow(
      SecretDecryptionError,
    );
  });

  it('rejeita ciphertext adulterado com erro estável', () => {
    const encryption = service({
      nodeEnv: 'production',
      settingsEncryptionKey: KEY_ONE,
    });
    const encrypted = encryption.encrypt('secret', 'tenant:a');
    const parts = encrypted.split(':');
    const replacement = parts[5].endsWith('A') ? 'B' : 'A';
    parts[5] = `${parts[5].slice(0, -1)}${replacement}`;

    expect(() => encryption.decrypt(parts.join(':'), 'tenant:a')).toThrow(
      new SecretDecryptionError(),
    );
  });

  it.each(['not-base64', `${'A'.repeat(42)}==`, `${'A'.repeat(44)}`])(
    'rejeita chave inválida: %s',
    (settingsEncryptionKey) => {
      expect(() =>
        service({ nodeEnv: 'production', settingsEncryptionKey }),
      ).toThrow('SETTINGS_ENCRYPTION_KEY deve ser base64 de exatamente 32 bytes.');
    },
  );

  it('falha no boot de produção sem chave independente', () => {
    expect(() =>
      service({ nodeEnv: 'production', authSecret: 'not-used' }),
    ).toThrow(/SETTINGS_ENCRYPTION_KEY/);
  });

  it('considera chave composta apenas de espaços como ausente', () => {
    expect(() =>
      service({
        nodeEnv: 'production',
        settingsEncryptionKey: '   ',
        authSecret: 'not-used',
      }),
    ).toThrow(/SETTINGS_ENCRYPTION_KEY/);
  });
});
