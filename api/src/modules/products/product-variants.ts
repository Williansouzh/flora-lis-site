import { randomBytes } from 'node:crypto';

export const VARIANT_ID_PATTERN = /^var_[a-f0-9]{24}$/;

export function createVariantId(): string {
  return `var_${randomBytes(12).toString('hex')}`;
}

export function normalizeVariantSku(value?: string | null): string | undefined {
  const normalized = value?.trim().toUpperCase();
  return normalized || undefined;
}
