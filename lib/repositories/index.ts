import { ApiProductRepository } from './product.repository.api'
import { ApiEventRepository } from './event.repository.api'
import { ApiOrderRepository } from './order.repository.api'
import { ApiMetricsRepository } from './metrics.repository.api'
import { ApiPickupPointRepository } from './pickup-point.repository.api'
import { ApiSettingsRepository } from './settings.repository.api'
import { ApiCouponRepository } from './coupon.repository.api'
import { ApiTenantRepository } from './tenant.repository.api'
import { ApiDeliveryZoneRepository } from './delivery-zone.repository.api'
import { ApiTeamRepository } from './team.repository.api'
import { ApiAuditRepository } from './audit.repository.api'
import { ApiAppLogRepository } from './app-log.repository.api'
import { ApiCampaignRepository } from './campaign.repository.api'
import { ApiShowcaseRepository } from './showcase.repository.api'
import { ApiCashSessionRepository } from './cash-session.repository.api'
import { ApiReviewRepository } from './review.repository.api'
import { ApiLoyaltyRepository } from './loyalty.repository.api'
import type {
  IEventRepository,
  IOrderRepository,
  IProductRepository,
} from './types'

/**
 * Ponto único de composição (composition root) dos repositórios.
 *
 * O resto do app importa SEMPRE daqui:
 *   import { productRepository } from '@/lib/repositories'
 *
 * Hoje as implementações conversam com a API NestJS via HTTP
 * (`*.repository.api.ts`). Como as instâncias são sem estado, basta criá-las
 * uma vez. Para trocar a fonte de dados, altere apenas estas três linhas —
 * nenhuma página, Route Handler ou Server Action precisa mudar.
 */
export const productRepository: IProductRepository = new ApiProductRepository()
export const eventRepository: IEventRepository = new ApiEventRepository()
export const orderRepository: IOrderRepository = new ApiOrderRepository()
export const metricsRepository = new ApiMetricsRepository()
export const pickupPointRepository = new ApiPickupPointRepository()
export const settingsRepository = new ApiSettingsRepository()
export const couponRepository = new ApiCouponRepository()
export const tenantRepository = new ApiTenantRepository()
export const deliveryZoneRepository = new ApiDeliveryZoneRepository()
export const teamRepository = new ApiTeamRepository()
export const auditRepository = new ApiAuditRepository()
export const appLogRepository = new ApiAppLogRepository()
export const campaignRepository = new ApiCampaignRepository()
export const showcaseRepository = new ApiShowcaseRepository()
export const cashSessionRepository = new ApiCashSessionRepository()
export const reviewRepository = new ApiReviewRepository()
export const loyaltyRepository = new ApiLoyaltyRepository()
