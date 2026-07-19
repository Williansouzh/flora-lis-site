'use client'

import { MessageCircle } from 'lucide-react'

/**
 * Botão flutuante do WhatsApp da loja. Sem número configurado nas Settings do
 * tenant, o botão não aparece — nunca cai num número global, que seria o da
 * plataforma e não o da floricultura.
 */
export function WhatsAppButton({ number }: { number?: string }) {
  const phone = (number ?? '').replace(/\D/g, '')
  if (!phone) return null

  return (
    <a
      href={`https://wa.me/${phone}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar com a loja no WhatsApp"
      className="fixed bottom-6 right-6 z-40 flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-110 active:scale-95"
    >
      <MessageCircle className="size-7" />
    </a>
  )
}
