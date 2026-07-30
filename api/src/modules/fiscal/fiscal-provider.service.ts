import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface FiscalProviderResult {
  id: string;
  status: 'authorized' | 'rejected' | 'processing';
  chave?: string;
  numero?: string;
  serie?: string;
  protocolo?: string;
  danfeUrl?: string;
  xmlUrl?: string;
  message?: string;
}

/** Adaptador HTTP neutro: o endpoint configurado traduz para Focus/PlugNotas/etc. */
@Injectable()
export class FiscalProviderService {
  constructor(private readonly config: ConfigService) {}

  async emit(payload: Record<string, unknown>): Promise<FiscalProviderResult> {
    const url = this.config.get<string>('fiscalProviderUrl') ?? process.env.FISCAL_PROVIDER_URL;
    const token = this.config.get<string>('fiscalProviderToken') ?? process.env.FISCAL_PROVIDER_TOKEN;
    if (!url || !token) {
      throw new Error('Provedor fiscal não configurado na plataforma.');
    }
    if (this.config.get<string>('nodeEnv') === 'production' && !url.startsWith('https://')) {
      throw new Error('O provedor fiscal deve usar HTTPS em produção.');
    }
    const response = await fetch(`${url.replace(/\/$/, '')}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const body = await response.json().catch(() => null) as FiscalProviderResult | null;
    if (!response.ok || !body) throw new Error(body?.message || `Provedor fiscal respondeu HTTP ${response.status}.`);
    return body;
  }

  async cancel(providerId: string, reason: string): Promise<void> {
    const url = this.config.get<string>('fiscalProviderUrl');
    const token = this.config.get<string>('fiscalProviderToken');
    if (!url || !token) throw new Error('Provedor fiscal não configurado na plataforma.');
    const response = await fetch(`${url.replace(/\/$/, '')}/documents/${encodeURIComponent(providerId)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(body?.message || `Cancelamento fiscal respondeu HTTP ${response.status}.`);
    }
  }
}
