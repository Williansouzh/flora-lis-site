import { apiFetch } from '@/lib/api/client'

export type TeamRole = 'master' | 'gerente' | 'caixa'

export interface TeamUser {
  id: string
  name: string
  email: string
  role: TeamRole
  createdAt: string
}

/** Equipe do painel da loja (admins do tenant atual). */
export class ApiTeamRepository {
  async list(): Promise<TeamUser[]> {
    const { users } = await apiFetch<{ users: TeamUser[] }>('/users', {
      auth: 'admin',
    })
    return users
  }

  create(data: {
    name: string
    email: string
    password: string
    role: TeamRole
  }): Promise<TeamUser> {
    return apiFetch<TeamUser>('/users', { method: 'POST', body: data, auth: 'admin' })
  }

  update(id: string, patch: { role?: TeamRole; password?: string }): Promise<TeamUser> {
    return apiFetch<TeamUser>(`/users/${id}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    })
  }

  async remove(id: string): Promise<void> {
    await apiFetch(`/users/${id}`, { method: 'DELETE', auth: 'admin' })
  }

  async changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiFetch('/users/me/password', {
      method: 'PATCH',
      body: { currentPassword, newPassword },
      auth: 'admin',
    })
  }
}
