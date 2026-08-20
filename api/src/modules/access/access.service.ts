import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  CAPABILITIES,
  CAPABILITY_LABELS,
  type Capability,
  defaultCapabilitiesFor,
} from 'src/common/access/capabilities';
import type { AuthenticatedUser } from 'src/common/roles';
import { OutboxRepository } from '../outbox/outbox.repository';
import { UsersService } from '../users/users.service';
import { AccessRepository } from './access.repository';
import type { GrantEffect } from './schemas/permission-grant.schema';

export interface EffectiveAccess {
  role: string;
  capabilities: Capability[];
  grants: { capability: Capability; effect: GrantEffect; reason: string }[];
}

/**
 * Permissões efetivas de cada membro da equipe.
 *
 * Efetivo = padrão do papel **mais** o que foi concedido **menos** o que foi
 * negado. Negar vence: uma decisão explícita da loja não pode ser desfeita
 * por um padrão.
 */
@Injectable()
export class AccessService {
  private readonly logger = new Logger(AccessService.name);

  constructor(
    private readonly repo: AccessRepository,
    private readonly users: UsersService,
    private readonly outbox: OutboxRepository,
  ) {}

  catalog() {
    return CAPABILITIES.map((capability) => ({
      capability,
      label: CAPABILITY_LABELS[capability],
    }));
  }

  /** Capabilities de quem está na request. Superadmin passa por definição. */
  async capabilitiesOf(user: AuthenticatedUser): Promise<Set<Capability>> {
    const effective = new Set(defaultCapabilitiesFor(user.role));
    if (user.role === 'superadmin') return effective;

    const grants = await this.repo.listForUser(user.sub);
    for (const grant of grants) {
      if (grant.effect === 'allow') effective.add(grant.capability);
      else effective.delete(grant.capability);
    }
    return effective;
  }

  async describe(userId: string): Promise<EffectiveAccess> {
    const user = await this.users.findById(userId);
    if (!user || user.role === 'superadmin') {
      throw new NotFoundException('Usuário não encontrado.');
    }
    const grants = await this.repo.listForUser(userId);
    const capabilities = new Set(defaultCapabilitiesFor(user.role));
    for (const grant of grants) {
      if (grant.effect === 'allow') capabilities.add(grant.capability);
      else capabilities.delete(grant.capability);
    }
    return {
      role: user.role,
      capabilities: [...capabilities].sort(),
      grants: grants.map((grant) => ({
        capability: grant.capability,
        effect: grant.effect,
        reason: grant.reason,
      })),
    };
  }

  /**
   * Concede ou nega uma capability para um membro.
   *
   * Duas travas contra lockout: ninguém decide sobre a própria permissão, e o
   * dono da loja não perde a gestão da equipe — sem elas, um clique deixaria
   * a loja sem quem pudesse desfazê-lo.
   */
  async decide(
    userId: string,
    input: { capability: Capability; effect: GrantEffect; reason?: string },
    actor: AuthenticatedUser,
  ): Promise<EffectiveAccess> {
    const user = await this.users.findById(userId);
    if (!user || user.role === 'superadmin') {
      throw new NotFoundException('Usuário não encontrado.');
    }
    if (userId === actor.sub) {
      throw new ForbiddenException(
        'Você não pode alterar as próprias permissões.',
      );
    }
    if (
      input.effect === 'deny' &&
      input.capability === 'team.manage' &&
      user.role === 'master'
    ) {
      throw new ForbiddenException(
        'O proprietário da loja não pode perder a gestão da equipe.',
      );
    }

    await this.repo.upsert({
      userId,
      capability: input.capability,
      effect: input.effect,
      grantedBy: actor.sub,
      reason: (input.reason ?? '').slice(0, 200),
    });
    await this.publish(
      input.effect === 'allow'
        ? 'access.permission-granted'
        : 'access.permission-revoked',
      userId,
      { capability: input.capability, role: user.role },
    );
    return this.describe(userId);
  }

  /** Volta a capability ao padrão do papel. */
  async reset(
    userId: string,
    capability: Capability,
    actor: AuthenticatedUser,
  ): Promise<EffectiveAccess> {
    if (userId === actor.sub) {
      throw new ForbiddenException(
        'Você não pode alterar as próprias permissões.',
      );
    }
    const removed = await this.repo.remove(userId, capability);
    if (removed) {
      await this.publish('access.permission-granted', userId, {
        capability,
        reset: true,
      });
    }
    return this.describe(userId);
  }

  /** Chamado quando o papel muda: o padrão novo passa a valer. */
  async roleChanged(userId: string, role: string): Promise<void> {
    await this.publish('access.role.updated', userId, { role });
  }

  forgetUser(userId: string): Promise<number> {
    return this.repo.removeAllForUser(userId);
  }

  private async publish(
    type:
      | 'access.role.updated'
      | 'access.permission-granted'
      | 'access.permission-revoked',
    userId: string,
    extra: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.outbox.enqueue({
        type,
        aggregateId: userId,
        deduplicationKey: `${type}:${userId}:${JSON.stringify(extra)}:${Date.now()}`,
        // Sem nome nem e-mail: o evento pode sair por webhook.
        payload: { userId, ...extra },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'erro desconhecido';
      this.logger.warn(`Evento ${type} não publicado: ${message}`);
    }
  }
}
