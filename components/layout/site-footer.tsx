// lucide não distribui mais ícones de marca — ThumbsUp representa o Facebook.
import { Camera, ThumbsUp } from 'lucide-react'
import { LocaleLink } from '@/components/i18n/locale-link'
import { STORE_NAME } from '@/lib/constants'

interface SiteFooterProps {
  storeName?: string
  tagline?: string
  instagramUrl?: string
  facebookUrl?: string
  whatsappNumber?: string
  /** Horários (texto livre; quebras de linha preservadas). */
  hours?: string
  address?: string
  verified?: boolean
  labels: SiteFooterLabels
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

/*
 * Rótulo virou CHAVE — a vitrine não monta o provider do next-intl (ADR-0010),
 * então o texto chega resolvido do servidor em `labels`.
 */
const NAV_COLUMN = [
  { href: '/produtos', key: 'catalog' },
  { href: '/eventos', key: 'events' },
  { href: '/sobre', key: 'about' },
  { href: '/conta', key: 'orders' },
] as const

export type { SiteFooterLabels } from '@/lib/i18n/header-keys'
import type { SiteFooterLabels } from '@/lib/i18n/header-keys'

/** Link do rodapé: sublinhado dourado que cresce da esquerda no hover. */
function FooterLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <LocaleLink
      href={href}
      className="link-underline text-xs font-light text-creme/70 transition-colors duration-300 ease-editorial hover:text-creme"
    >
      {children}
    </LocaleLink>
  )
}

function ColumnTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-6 text-[0.625rem] font-medium uppercase tracking-[0.3em] text-pedra">
      {children}
    </h3>
  )
}

export function SiteFooter({
  storeName = STORE_NAME,
  tagline,
  instagramUrl,
  facebookUrl,
  whatsappNumber,
  hours,
  address,
  verified = false,
  labels,
}: SiteFooterProps) {
  const phone = formatPhone(whatsappNumber)

  return (
    <footer className="border-t border-creme/10 bg-tinta">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 pb-10 pt-20 md:grid-cols-2 md:px-12 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <p className="font-heading text-[1.375rem] font-light text-creme">
            {storeName}
          </p>
          <p className="mt-1 text-[0.4375rem] font-medium uppercase tracking-[0.5em] text-dourado-claro">
            Floricultura artesanal
          </p>
          {verified && (
            <p className="mt-3 inline-flex rounded-full border border-musgo/50 px-3 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-creme">
              Loja verificada
            </p>
          )}
          <p className="mt-6 max-w-xs text-xs leading-[1.8] text-creme/65">
            {tagline?.trim() || labels.tagline}
          </p>
        </div>

        <nav aria-label={labels.nav}>
          <ColumnTitle>{labels.navTitle}</ColumnTitle>
          <ul className="flex flex-col gap-3">
            {NAV_COLUMN.map((link) => (
              <li key={link.href}>
                <FooterLink href={link.href}>{labels[link.key]}</FooterLink>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <ColumnTitle>{labels.contactTitle}</ColumnTitle>
          <ul className="flex flex-col gap-3 text-xs font-light text-creme/70">
            {phone && <li>{phone}</li>}
            {address?.trim() && <li className="leading-[1.8]">{address}</li>}
            {!phone && !address?.trim() && <li>{labels.contactFallback}</li>}
          </ul>

          {(instagramUrl || facebookUrl) && (
            <ul className="mt-6 flex gap-4">
              {instagramUrl && (
                <li>
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${storeName} — Instagram`}
                    className="inline-flex text-creme/50 transition-colors duration-300 ease-editorial hover:text-dourado-claro"
                  >
                    <Camera className="size-4" strokeWidth={1.5} />
                  </a>
                </li>
              )}
              {facebookUrl && (
                <li>
                  <a
                    href={facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${storeName} — Facebook`}
                    className="inline-flex text-creme/50 transition-colors duration-300 ease-editorial hover:text-dourado-claro"
                  >
                    <ThumbsUp className="size-4" strokeWidth={1.5} />
                  </a>
                </li>
              )}
            </ul>
          )}
        </div>

        <div>
          <ColumnTitle>{labels.hoursTitle}</ColumnTitle>
          <p className="whitespace-pre-line text-xs font-light leading-[1.8] text-creme/70">
            {hours?.trim() || labels.hoursFallback}
          </p>
        </div>
      </div>

      <div className="border-t border-creme/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-8 text-[0.625rem] text-creme/55 md:flex-row md:items-center md:justify-between md:px-12">
          <p>{labels.copyright}</p>
          <FooterLink href="/privacidade">{labels.privacy}</FooterLink>
          {/*
            Nada de "Crie a loja da sua floricultura" nem "Área administrativa"
            aqui. O primeiro anunciava a PLATAFORMA no rodapé de toda loja
            cliente — o visitante da floricultura descobria que ela é um
            template, o que derruba a percepção de marca própria. O segundo
            expunha a porta do painel para qualquer visitante sem ganho nenhum
            (o lojista chega em /admin direto). A captação do SaaS vive na
            landing /cadastro, que é o lugar dela.
          */}
        </div>
      </div>
    </footer>
  )
}
