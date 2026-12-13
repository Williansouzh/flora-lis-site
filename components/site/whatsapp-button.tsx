'use client'

import { usePathname } from 'next/navigation'

/**
 * Botão flutuante do WhatsApp da loja. Sem número configurado nas Settings do
 * tenant, o botão não aparece — nunca cai num número global, que seria o da
 * plataforma e não o da floricultura.
 *
 * O ícone é um SVG inline: o lucide deixou de distribuir marcas registradas e
 * um genérico de "balão de conversa" não é reconhecido como WhatsApp.
 */
function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-7 fill-current">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35Z" />
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.32 4.96L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23 2.2 0 4.27.86 5.83 2.41a8.19 8.19 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Z" />
    </svg>
  )
}

export function WhatsAppButton({
  number,
  label,
}: {
  number?: string
  /** Resolvido no servidor pelo layout — ver `lib/i18n/server-labels`. */
  label: string
}) {
  const pathname = usePathname()
  const phone = (number ?? '').replace(/\D/g, '')
  if (!phone || pathname?.includes('/checkout')) return null

  return (
    <a
      href={`https://wa.me/${phone}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="group fixed bottom-4 right-4 z-40 flex items-center gap-3 max-md:in-data-[buy-bar]:bottom-24 max-md:in-data-[cookie-banner]:bottom-36 md:bottom-8 md:right-8 md:in-data-[cookie-banner]:bottom-24"
    >
      {/* Rótulo que desliza à esquerda no hover/foco. */}
      <span className="pointer-events-none hidden translate-x-2 whitespace-nowrap bg-tinta px-4 py-2 text-nano uppercase tracking-caps text-creme opacity-0 transition-[opacity,translate] duration-300 ease-editorial group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 md:block">
        Fale conosco
      </span>
      <span className="flex size-14 items-center justify-center rounded-full bg-musgo text-creme shadow-[0_8px_32px_rgb(45_74_62_/_0.3)] transition-[scale,box-shadow] duration-300 ease-editorial group-hover:scale-110 group-hover:shadow-[0_12px_40px_rgb(45_74_62_/_0.45)] group-active:scale-95">
        <WhatsAppIcon />
      </span>
    </a>
  )
}
