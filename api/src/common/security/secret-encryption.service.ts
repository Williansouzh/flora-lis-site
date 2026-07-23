import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const FORMAT = 'enc';
const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;

interface KeyEntry {
  id: string;
  value: Buffer;
}

export interface DecryptedSecret {
  plaintext: string;
  encrypted: boolean;
  usesCurrentKey: boolean;
}

export class SecretDecryptionError extends Error {
  constructor() {
    super('Não foi possível descriptografar a credencial armazenada.');
    this.name = 'SecretDecryptionError';
  }
}

/**
 * Envelope versionado para segredos de configuração.
 *
 * Formato: enc:v1:<key-id>:<iv>:<tag>:<ciphertext>, com os binários em
 * base64url. O AAD recebido pelo chamador vincula o valor ao tenant/campo,
 * impedindo que um ciphertext copiado entre lojas seja aceito.
 */
@Injectable()
export class SecretEncryptionService {
  private readonly current: KeyEntry;
  private readonly keys: Map<string, KeyEntry>;

  constructor(config: ConfigService) {
    const nodeEnv = config.get<string>('nodeEnv') ?? 'development';
    const configured = config.get<string>('settingsEncryptionKey')?.trim();
    const authSecret = config.get<string>('authSecret') ?? '';

    if (!configured && nodeEnv === 'production') {
      throw new Error(
        'SETTINGS_ENCRYPTION_KEY é obrigatória em produção.',
      );
    }

    // Desenvolvimento/testes continuam simples, porém ainda exercitam a mesma
    // cifra. Produção exige uma chave independente e falha no boot sem ela.
    const currentValue = configured
      ? this.parseKey(configured)
      : createHash('sha256').update(`settings:${authSecret}`).digest();
    this.current = this.toEntry(currentValue);

    const previous = (config.get<string>('settingsEncryptionPreviousKeys') ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => this.toEntry(this.parseKey(value)));

    this.keys = new Map(
      [this.current, ...previous].map((entry) => [entry.id, entry]),
    );
  }

  encrypt(plaintext: string, context: string): string {
    if (!plaintext) return '';

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.current.value, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return [
      FORMAT,
      VERSION,
      this.current.id,
      iv.toString('base64url'),
      tag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join(':');
  }

  decrypt(value: string, context: string): DecryptedSecret {
    if (!value) {
      return { plaintext: '', encrypted: false, usesCurrentKey: true };
    }
    if (!value.startsWith(`${FORMAT}:`)) {
      return {
        plaintext: value,
        encrypted: false,
        usesCurrentKey: false,
      };
    }

    try {
      const [format, version, keyId, ivValue, tagValue, ciphertextValue] =
        value.split(':');
      if (
        format !== FORMAT ||
        version !== VERSION ||
        !keyId ||
        !ivValue ||
        !tagValue ||
        !ciphertextValue
      ) {
        throw new SecretDecryptionError();
      }

      const key = this.keys.get(keyId);
      if (!key) throw new SecretDecryptionError();

      const decipher = createDecipheriv(
        ALGORITHM,
        key.value,
        Buffer.from(ivValue, 'base64url'),
      );
      decipher.setAAD(Buffer.from(context, 'utf8'));
      decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
      const plaintext = Buffer.concat([
        decipher.update(Buffer.from(ciphertextValue, 'base64url')),
        decipher.final(),
      ]).toString('utf8');

      return {
        plaintext,
        encrypted: true,
        usesCurrentKey: key.id === this.current.id,
      };
    } catch (error) {
      if (error instanceof SecretDecryptionError) throw error;
      throw new SecretDecryptionError();
    }
  }

  private parseKey(value: string): Buffer {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(value)) {
      throw new Error(
        'SETTINGS_ENCRYPTION_KEY deve ser base64 de exatamente 32 bytes.',
      );
    }
    const key = Buffer.from(value, 'base64');
    if (key.length !== KEY_BYTES) {
      throw new Error(
        'SETTINGS_ENCRYPTION_KEY deve ser base64 de exatamente 32 bytes.',
      );
    }
    return key;
  }

  private toEntry(value: Buffer): KeyEntry {
    return {
      id: createHash('sha256').update(value).digest('hex').slice(0, 16),
      value,
    };
  }
}
