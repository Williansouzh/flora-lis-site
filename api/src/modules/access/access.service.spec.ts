import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AccessService } from './access.service';
import type { AccessRepository } from './access.repository';
import type { UsersService } from '../users/users.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { AuthenticatedUser } from 'src/common/roles';
import { CAPABILITIES } from 'src/common/access/capabilities';
import type { PermissionGrantDocument } from './schemas/permission-grant.schema';

const OWNER: AuthenticatedUser = {
  sub: 'owner-1',
  email: 'dona@loja.test',
  name: 'Dona',
  role: 'master',
};

function grant(
  capability: string,
  effect: 'allow' | 'deny',
): PermissionGrantDocument {
  return { capability, effect, reason: '' } as unknown as PermissionGrantDocument;
}

function build(options: {
  role?: string;
  grants?: PermissionGrantDocument[];
  target?: unknown;
} = {}) {
  const repo = {
    listForUser: jest.fn().mockResolvedValue(options.grants ?? []),
    upsert: jest.fn().mockResolvedValue(null),
    remove: jest.fn().mockResolvedValue(true),
    removeAllForUser: jest.fn().mockResolvedValue(2),
  } as unknown as AccessRepository;
  const users = {
    findById: jest.fn().mockResolvedValue(
      options.target === undefined
        ? { id: 'user-2', role: options.role ?? 'gerente' }
        : options.target,
    ),
  } as unknown as UsersService;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  return { service: new AccessService(repo, users, outbox), repo, outbox };
}

describe('AccessService', () => {
  it('o padrão do gerente é o acesso de hoje, menos a equipe', async () => {
    const { service } = build();

    const capabilities = await service.capabilitiesOf({
      ...OWNER,
      sub: 'user-2',
      role: 'gerente',
    });

    expect(capabilities.has('orders.refund')).toBe(true);
    expect(capabilities.has('team.manage')).toBe(false);
  });

  it('o caixa só opera o PDV', async () => {
    const { service } = build();

    const capabilities = await service.capabilitiesOf({
      ...OWNER,
      sub: 'user-3',
      role: 'caixa',
    });

    expect([...capabilities]).toEqual(['pos.operate']);
  });

  it('concessão adiciona o que o papel não dá', async () => {
    const { service } = build({ grants: [grant('team.manage', 'allow')] });

    const capabilities = await service.capabilitiesOf({
      ...OWNER,
      sub: 'user-2',
      role: 'gerente',
    });

    expect(capabilities.has('team.manage')).toBe(true);
  });

  it('negar vence o padrão do papel', async () => {
    const { service } = build({ grants: [grant('orders.refund', 'deny')] });

    const capabilities = await service.capabilitiesOf({
      ...OWNER,
      sub: 'user-2',
      role: 'master',
    });

    expect(capabilities.has('orders.refund')).toBe(false);
    expect(capabilities.has('orders.manage')).toBe(true);
  });

  it('superadmin tem tudo e não consulta concessão', async () => {
    const { service, repo } = build({ grants: [grant('orders.refund', 'deny')] });

    const capabilities = await service.capabilitiesOf({
      ...OWNER,
      role: 'superadmin',
    });

    expect(capabilities.size).toBe(CAPABILITIES.length);
    expect(repo.listForUser).not.toHaveBeenCalled();
  });

  it('sessão de suporte carrega as negações do dono que ela representa', async () => {
    const { service } = build({ grants: [grant('orders.refund', 'deny')] });

    const capabilities = await service.capabilitiesOf({
      ...OWNER,
      sub: 'owner-da-loja',
      role: 'master',
      impersonatedBy: 'plataforma-1',
    });

    expect(capabilities.has('orders.refund')).toBe(false);
  });

  it('concede e publica o evento', async () => {
    const { service, repo, outbox } = build();

    await service.decide(
      'user-2',
      { capability: 'team.manage', effect: 'allow', reason: 'sócia' },
      OWNER,
    );

    expect(repo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        capability: 'team.manage',
        effect: 'allow',
        grantedBy: 'owner-1',
      }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'access.permission-granted' }),
    );
  });

  it('revogar publica o evento de revogação', async () => {
    const { service, outbox } = build();

    await service.decide(
      'user-2',
      { capability: 'orders.refund', effect: 'deny' },
      OWNER,
    );

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'access.permission-revoked' }),
    );
  });

  it('ninguém altera as próprias permissões', async () => {
    const { service, repo } = build();

    await expect(
      service.decide(
        'owner-1',
        { capability: 'orders.refund', effect: 'allow' },
        OWNER,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it('o proprietário não perde a gestão da equipe', async () => {
    const { service, repo } = build({ role: 'master' });

    await expect(
      service.decide(
        'user-2',
        { capability: 'team.manage', effect: 'deny' },
        OWNER,
      ),
    ).rejects.toThrow(/proprietário/i);
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it('o gerente pode perder a gestão que recebeu', async () => {
    const { service, repo } = build({ role: 'gerente' });

    await service.decide(
      'user-2',
      { capability: 'team.manage', effect: 'deny' },
      OWNER,
    );

    expect(repo.upsert).toHaveBeenCalled();
  });

  it('superadmin não é alvo de concessão', async () => {
    const { service } = build({ target: { id: 'x', role: 'superadmin' } });

    await expect(
      service.decide(
        'plataforma',
        { capability: 'orders.refund', effect: 'deny' },
        OWNER,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('resetar devolve a capability ao padrão do papel', async () => {
    const { service, repo } = build();

    const result = await service.reset('user-2', 'orders.refund', OWNER);

    expect(repo.remove).toHaveBeenCalledWith('user-2', 'orders.refund');
    expect(result.capabilities).toContain('orders.refund');
  });

  it('remover o membro apaga as decisões dele', async () => {
    const { service, repo } = build();

    await service.forgetUser('user-2');

    expect(repo.removeAllForUser).toHaveBeenCalledWith('user-2');
  });

  it('falha ao publicar não desfaz a decisão', async () => {
    const { service, outbox, repo } = build();
    (outbox.enqueue as jest.Mock).mockRejectedValue(new Error('outbox fora'));

    await expect(
      service.decide(
        'user-2',
        { capability: 'orders.refund', effect: 'deny' },
        OWNER,
      ),
    ).resolves.toMatchObject({ role: 'gerente' });
    expect(repo.upsert).toHaveBeenCalled();
  });
});
