'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { LocaleLink } from '@/components/i18n/locale-link'
import { Button } from '@/components/ui/button'
import {
  CONSENT_STORAGE_KEY,
  getConsentSnapshot,
  notifyConsent,
  subscribeConsent,
  type ConsentChoice,
} from '@/lib/privacy-consent'

export function CookieConsent({
  noticeLabel,
}: {
  /** Resolvido no servidor — este componente é client (lê o consentimento). */
  noticeLabel: string
}) {
  const choice = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    // O servidor não consegue ler localStorage. Renderizar "sem escolha"
    // garante que um visitante novo receba o aviso já no HTML; durante a
    // hidratação, uma decisão previamente salva o remove imediatamente.
    () => null,
  )

  function choose(choice: ConsentChoice) {
    localStorage.setItem(CONSENT_STORAGE_KEY, choice)
    notifyConsent(choice)
  }

  useEffect(() => {
    if (choice !== null) return
    document.documentElement.dataset.cookieBanner = ''
    return () => {
      delete document.documentElement.dataset.cookieBanner
    }
  }, [choice])

  if (choice !== null) return null

  return (
    <div
      role="dialog"
      aria-label={noticeLabel}
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg sm:px-6"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-texto-suave">
          Usamos cookies essenciais para o funcionamento do site. Ao continuar
          navegando, você concorda com nossa{' '}
          <LocaleLink
            href="/privacidade"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Política de Privacidade
          </LocaleLink>
          .
        </p>
        <div className="flex shrink-0 gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => choose('rejected')}
          >
            Recusar opcionais
          </Button>
          <Button size="sm" onClick={() => choose('accepted')}>
            Aceitar
          </Button>
        </div>
      </div>
    </div>
  )
}
