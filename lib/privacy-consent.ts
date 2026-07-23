export const CONSENT_STORAGE_KEY = 'flora-lis-cookie-consent-v1'
export const CONSENT_EVENT = 'flora-lis:consent-change'

export type ConsentChoice = 'accepted' | 'rejected'

export function getConsentSnapshot(): ConsentChoice | null {
  const value = localStorage.getItem(CONSENT_STORAGE_KEY)
  return value === 'accepted' || value === 'rejected' ? value : null
}

export function subscribeConsent(onChange: () => void): () => void {
  const handle = () => onChange()
  window.addEventListener(CONSENT_EVENT, handle)
  window.addEventListener('storage', handle)
  return () => {
    window.removeEventListener(CONSENT_EVENT, handle)
    window.removeEventListener('storage', handle)
  }
}

export function notifyConsent(choice: ConsentChoice): void {
  window.dispatchEvent(
    new CustomEvent<ConsentChoice>(CONSENT_EVENT, { detail: choice }),
  )
}
