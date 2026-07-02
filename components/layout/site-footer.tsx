import Link from 'next/link'
import { Clock, Camera, Phone } from 'lucide-react'
import { STORE_NAME } from '@/lib/constants'

interface SiteFooterProps {
  storeName?: string
  tagline?: string
  instagramUrl?: string
  whatsappNumber?: string
}

/** Formata 5511999999999 → (11) 99999-9999 para exibição. */
function formatPhone(raw?: string): string | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (digits.length < 10) return null
  const local = digits.startsWith('55') ? digits.slice(2) : digits
  const ddd = local.slice(0, 2)
  const number = local.slice(2)
  const split = number.length > 8 ? 5 : 4
  return `(${ddd}) ${number.slice(0, split)}-${number.slice(split)}`
}

/** Extrai o @usuário de uma URL de perfil do Instagram. */
function instagramHandle(url?: string): string | null {
  if (!url) return null
  const m = /instagram\.com\/([\w.]+)/i.exec(url)
  return m ? `@${m[1]}` : null
}

export function SiteFooter({
  storeName = STORE_NAME,
  tagline,
  instagramUrl,
  whatsappNumber,
}: SiteFooterProps) {
  const year = new Date().getFullYear()
  const phone = formatPhone(whatsappNumber)
  const handle = instagramHandle(instagramUrl)

  return (
    <footer className="mt-24 border-t border-border bg-creme-escuro">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-4 md:px-6">
        <div className="md:col-span-1">
          <span className="font-heading text-2xl font-semibold text-vinho">
            {storeName}
          </span>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-texto-suave">
            {tagline?.trim() ||
              'Flores que falam pelo coração. Buquês, arranjos e presentes feitos à mão, com carinho e dedicação.'}
          </p>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-vinho">
            Navegação
          </h3>
          <ul className="flex flex-col gap-2 text-sm text-texto-suave">
            <li>
              <Link href="/produtos" className="hover:text-vinho">
                Catálogo
              </Link>
            </li>
            <li>
              <Link href="/eventos" className="hover:text-vinho">
                Eventos
              </Link>
            </li>
            <li>
              <Link href="/sobre" className="hover:text-vinho">
                Sobre nós
              </Link>
            </li>
            <li>
              <Link href="/admin/login" className="hover:text-vinho">
                Área administrativa
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-vinho">
            Contato
          </h3>
          <ul className="flex flex-col gap-3 text-sm text-texto-suave">
            {phone && (
              <li className="flex items-center gap-2">
                <Phone className="size-4 text-dourado" />
                {phone}
              </li>
            )}
            {handle && (
              <li className="flex items-center gap-2">
                <Camera className="size-4 text-dourado" />
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-vinho"
                >
                  {handle}
                </a>
              </li>
            )}
            {!phone && !handle && (
              <li className="text-texto-suave">Fale conosco pelo WhatsApp.</li>
            )}
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-vinho">
            Horários
          </h3>
          <ul className="flex flex-col gap-3 text-sm text-texto-suave">
            <li className="flex items-start gap-2">
              <Clock className="mt-0.5 size-4 text-dourado" />
              <span>
                Seg a Sex: 8h às 19h
                <br />
                Sábado: 8h às 14h
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border/70">
        <p className="mx-auto max-w-6xl px-4 py-6 text-center text-xs text-texto-suave md:px-6">
          © {year} {storeName}. Feito com carinho entre flores.
        </p>
      </div>
    </footer>
  )
}
