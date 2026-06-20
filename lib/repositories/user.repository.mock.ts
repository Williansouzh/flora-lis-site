import type { AdminUser } from '@/types/user'
import { adminUsersSeed } from '@/lib/data/users.mock'
import type { IUserRepository } from './types'

export class MockUserRepository implements IUserRepository {
  private users: AdminUser[] = adminUsersSeed.map((u) => ({ ...u }))

  async findByEmail(email: string): Promise<AdminUser | null> {
    const normalized = email.toLowerCase().trim()
    return this.users.find((u) => u.email.toLowerCase() === normalized) ?? null
  }

  async findById(id: string): Promise<AdminUser | null> {
    return this.users.find((u) => u.id === id) ?? null
  }
}
