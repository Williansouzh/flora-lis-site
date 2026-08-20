import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { WhatsappConfigService } from './whatsapp-config.service';
import type { WhatsappRepository } from './whatsapp.repository';
import type { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import type { TenantsService } from '../tenants/tenants.service';
import type { WhatsappConfigDocument } from './schemas/whatsapp-config.schema';

const TENANT_ID = new Types.ObjectId();

function config(overrides: Record<string, unknown> = {}): WhatsappConfigDocument {
  return {
    id: 'config-1',
    tenantId: TENANT_ID,
    wabaId: 'waba-1',
    phoneNumberId: '5511999999999',
    displayNumber: '+55 11 99999-9999',
    accessTokenEncrypted: 'cofre:abc',
    templates: [{ key: 'orderConfirmed', name: 'pedido_confirmado' }],
    active: true,
    save: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as WhatsappConfigDocument;
}

function tenant(overrides: Record<string, unknown> = {}) {
  return {
    id: String(TENANT_ID),
    slug: 'rosa-espinho',
    name: 'Rosa & Espinho',
    status: 'active',
    effectivePlan: 'complete',
    customDomain: null,
    customDomainStatus: 'none',
    ...overrides,
  };
}

function build(overrides: { config?: WhatsappConfigDocument | null; tenant?: unknown } = {}) {
  const stored = overrides.config === undefined ? config() : overrides.config;
  const repo = {
    config: jest.fn().mockResolvedValue(stored),
    newConfig: jest.fn().mockReturnValue(config({ wabaId: '', phoneNumberId: null, accessTokenEncrypted: '', active: false, templates: [] })),
    findByPhoneNumberId: jest.fn().mockResolvedValue(stored),
  } as unknown as WhatsappRepository;
  const encryption = {
    encrypt: jest.fn().mockReturnValue('cofre:novo'),
    decrypt: jest.fn().mockReturnValue({ plaintext: 'EAAG-token-da-loja' }),
  } as unknown as SecretEncryptionService;
  const tenants = {
    findById: jest
      .fn()
      .mockResolvedValue(
        overrides.tenant === undefined ? tenant() : overrides.tenant,
      ),
  } as unknown as TenantsService;
  const configService = {
    get: jest.fn().mockReturnValue('floraelis.com.br'),
  } as unknown as ConfigService;
  return {
    service: new WhatsappConfigService(repo, encryption, tenants, configService),
    repo,
    encryption,
    stored,
  };
}

describe('WhatsappConfigService', () => {
  it('a tela nunca recebe o token, só se ele existe', async () => {
    const { service } = build();

    const view = await service.get();

    expect(view).toMatchObject({ hasAccessToken: true, active: true });
    expect(JSON.stringify(view)).not.toContain('cofre:abc');
    expect(view).not.toHaveProperty('accessToken');
  });

  it('guarda o token cifrado no cofre da loja', async () => {
    const { service, encryption, stored } = build();

    await service.update({ accessToken: 'EAAG-novo' });

    expect(encryption.encrypt).toHaveBeenCalledWith(
      'EAAG-novo',
      expect.stringContaining(':whatsapp:cloud-api'),
    );
    expect(stored!.accessTokenEncrypted).toBe('cofre:novo');
  });

  it('recusa ativar sem credencial completa', async () => {
    const { service } = build({
      config: config({ accessTokenEncrypted: '', active: false }),
    });

    await expect(service.update({ active: true })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('número já usado por outra loja vira conflito legível', async () => {
    const { service, stored } = build();
    (stored!.save as jest.Mock).mockRejectedValue({ code: 11000 });

    await expect(
      service.update({ phoneNumberId: '5511888888888' }),
    ).rejects.toThrow(ConflictException);
  });

  it('resolve devolve host, token decifrado e templates da loja', async () => {
    const { service } = build();

    const resolved = await service.resolve('5511999999999');

    expect(resolved).toEqual({
      tenantId: String(TENANT_ID),
      tenantHost: 'rosa-espinho.floraelis.com.br',
      displayNumber: '+55 11 99999-9999',
      accessToken: 'EAAG-token-da-loja',
      templates: { orderConfirmed: 'pedido_confirmado' },
    });
  });

  it('domínio próprio verificado é o host devolvido', async () => {
    const { service } = build({
      tenant: tenant({
        customDomain: 'flores.com.br',
        customDomainStatus: 'verified',
      }),
    });

    expect((await service.resolve('5511999999999')).tenantHost).toBe(
      'flores.com.br',
    );
  });

  it('domínio ainda não verificado não roteia', async () => {
    const { service } = build({
      tenant: tenant({
        customDomain: 'flores.com.br',
        customDomainStatus: 'pending',
      }),
    });

    expect((await service.resolve('5511999999999')).tenantHost).toBe(
      'rosa-espinho.floraelis.com.br',
    );
  });

  it.each([
    ['número desconhecido', { config: null }],
    ['loja suspensa', { tenant: tenant({ status: 'suspended' }) }],
    ['plano sem o canal', { tenant: tenant({ effectivePlan: 'essential' }) }],
  ])('%s não resolve', async (_caso, overrides) => {
    const { service } = build(overrides as never);

    await expect(service.resolve('5511999999999')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('a recusa não diz qual dos motivos foi', async () => {
    const { service } = build({ tenant: tenant({ status: 'suspended' }) });

    await expect(service.resolve('5511999999999')).rejects.toThrow(
      'Número não atende nenhuma loja.',
    );
  });
});
