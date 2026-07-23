'use client'

import { useSyncExternalStore } from 'react'
import { Analytics } from '@vercel/analytics/next'
import {
  getConsentSnapshot,
  subscribeConsent,
} from '@/lib/privacy-consent'

/** Analytics não é inicializado até existir consentimento afirmativo. */
export function ConsentAwareAnalytics() {
  const choice = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    () => null,
  )
  return choice === 'accepted' ? <Analytics /> : null
}
