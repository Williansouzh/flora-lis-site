'use client'

import { Button } from '@/components/ui/button'
import {
  CONSENT_STORAGE_KEY,
  notifyConsent,
} from '@/lib/privacy-consent'

export function PrivacyChoices() {
  function reviewChoice() {
    localStorage.removeItem(CONSENT_STORAGE_KEY)
    notifyConsent('rejected')
    window.location.reload()
  }

  return (
    <Button type="button" variant="outline" onClick={reviewChoice}>
      Rever escolha de cookies
    </Button>
  )
}
