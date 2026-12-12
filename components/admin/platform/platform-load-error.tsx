'use client'

import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

/**
 * Falha ao carregar dados da plataforma. Sessão recusada (401/403) pede novo login; o resto mostra o
 * status e oferece tentar de novo. Nunca troca o erro por uma lista vazia.
 */
export function PlatformLoadErrorNotice({ status, onRetry }: { status: number; onRetry?: () => void }) {
  const t = useTranslations('admin.platform.loadError')
  const session = status === 401 || status === 403
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm">
      <div>
        <p className="font-medium text-destructive">{session ? t('sessionTitle') : t('title')}</p>
        <p className="text-texto-suave">
          {session ? t('sessionHint') : status > 0 ? t('statusHint', { status }) : t('networkHint')}
        </p>
      </div>
      {session ? (
        <Button asChild size="sm" variant="outline">
          <a href="/admin/login">{t('login')}</a>
        </Button>
      ) : (
        onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry}>
            {t('retry')}
          </Button>
        )
      )}
    </div>
  )
}
