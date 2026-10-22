import { apiFetch } from '@/lib/api/client'

/** Níveis persistidos — espelha `APP_LOG_LEVELS` na API. */
export const APP_LOG_LEVELS = ['warn', 'error', 'fatal'] as const
export type AppLogLevel = (typeof APP_LOG_LEVELS)[number]

/** Espelha `APP_LOG_RETENTION_DAYS` na API (índice TTL). */
export const APP_LOG_RETENTION_DAYS = 14

export interface AppLogEntry {
  id: string
  level: AppLogLevel
  context: string
  message: string
  stack: string
  tenantSlug: string
  requestId: string
  createdAt: string
}

export interface AppLogFilters {
  level?: string
  context?: string
  tenant?: string
  q?: string
}

export interface AppLogPage {
  items: AppLogEntry[]
  total: number
  pages: number
  contexts: string[]
}

export class ApiAppLogRepository {
  list(page = 1, filters: AppLogFilters = {}): Promise<AppLogPage> {
    return apiFetch<AppLogPage>('/operations/logs', {
      auth: 'admin',
      query: { page, limit: 50, ...filters },
    })
  }
}
