'use client'

import { ArrowLeft, MessageCircle, RefreshCw, Sprout } from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'

const PRIMARY_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium text-white shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAFAF8]'

const SECONDARY_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-full border bg-white/70 px-6 py-3 text-sm font-medium transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAFAF8]'

const primaryColor = 'var(--color-primary, #2D5016)'

/** WhatsApp da loja (público, embutido no bundle). Fallback numérico neutro. */
function whatsappHref(): string {
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? ''
  const digits = raw.replace(/\D/g, '')
  return digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent('Olá! Tive um erro no site e preciso de ajuda.')}`
    : '/'
}

/**
 * CTAs das páginas de erro, condicionais ao tipo. 404 = navegar de volta;
 * 500 = tentar de novo (recarrega) + falar no WhatsApp da loja.
 */
export function ErrorActions({ type }: { type: '404' | '500' }) {
  if (type === '404') {
    return (
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <LocaleLink
          href="/"
          className={PRIMARY_CLASSES}
          style={{
            backgroundColor: primaryColor,
            boxShadow: '0 6px 20px -10px var(--color-primary, #2D5016)',
          }}
        >
          <ArrowLeft className="size-4" aria-hidden />
          Voltar à loja
        </LocaleLink>
        <LocaleLink
          href="/produtos"
          className={SECONDARY_CLASSES}
          style={{
            color: primaryColor,
            borderColor:
              'color-mix(in srgb, var(--color-primary, #2D5016) 30%, transparent)',
          }}
        >
          <Sprout className="size-4" aria-hidden />
          Ver catálogo
        </LocaleLink>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <button
        type="button"
        onClick={() => window.location.reload()}
        className={PRIMARY_CLASSES}
        style={{
          backgroundColor: primaryColor,
          boxShadow: '0 6px 20px -10px var(--color-primary, #2D5016)',
        }}
      >
        <RefreshCw className="size-4" aria-hidden />
        Tentar novamente
      </button>
      <a
        href={whatsappHref()}
        target="_blank"
        rel="noopener noreferrer"
        className={SECONDARY_CLASSES}
        style={{
          color: primaryColor,
          borderColor:
            'color-mix(in srgb, var(--color-primary, #2D5016) 30%, transparent)',
        }}
      >
        <MessageCircle className="size-4" aria-hidden />
        Falar no WhatsApp
      </a>
    </div>
  )
}
