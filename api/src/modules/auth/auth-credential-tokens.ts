import { createHash, createHmac, randomBytes } from 'node:crypto';

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hashOtp(secret: string, userId: string, code: string): string {
  return createHmac('sha256', secret).update(`${userId}:${code}`).digest('hex');
}

export function passwordResetUrl(base: string, token: string): string {
  const origin = new URL(base);
  if (origin.protocol !== 'https:' && origin.protocol !== 'http:') {
    throw new Error('URL de reset deve usar HTTP(S).');
  }
  const url = new URL('/admin/recuperar-senha', origin);
  url.searchParams.set('token', token);
  return url.toString();
}
