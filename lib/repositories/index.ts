import { MockProductRepository } from './product.repository.mock'
import { MockEventRepository } from './event.repository.mock'
import { MockOrderRepository } from './order.repository.mock'
import { MockUserRepository } from './user.repository.mock'
import type {
  IEventRepository,
  IOrderRepository,
  IProductRepository,
  IUserRepository,
} from './types'

/**
 * Ponto único de composição (composition root) dos repositórios.
 *
 * O resto do app importa SEMPRE daqui:
 *   import { productRepository } from '@/lib/repositories'
 *
 * --- COMO MIGRAR PARA MONGODB ---
 * 1. Implemente `MongoProductRepository` (etc.) cumprindo as interfaces de
 *    `./types.ts`.
 * 2. Troque as instâncias abaixo pelas versões Mongo.
 * Nenhum outro arquivo (páginas, Route Handlers, services) precisa mudar.
 *
 * Os repositórios são guardados em `globalThis` para sobreviver ao
 * hot-reload do Next em desenvolvimento (mantendo o estado mockado).
 */
const globalForRepos = globalThis as unknown as {
  __floraRepos?: {
    product: IProductRepository
    event: IEventRepository
    order: IOrderRepository
    user: IUserRepository
  }
}

const repos =
  globalForRepos.__floraRepos ??
  (globalForRepos.__floraRepos = {
    product: new MockProductRepository(),
    event: new MockEventRepository(),
    order: new MockOrderRepository(),
    user: new MockUserRepository(),
  })

export const productRepository = repos.product
export const eventRepository = repos.event
export const orderRepository = repos.order
export const userRepository = repos.user
