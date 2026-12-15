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
  /**
   * Origem ABSOLUTA do site da plataforma (`https://floruna.com.br`,
   * `http://localhost:3000`). Tem de ser absoluta: a loja e a plataforma moram
   * em hosts diferentes, e um `/` daqui só devolveria à home da própria loja.
   * Resolvida no servidor, a partir do host da request.
   */
  platformUrl: string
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
      className="link-underline inline-flex min-h-11 items-center text-sm font-light text-creme/75 transition-colors duration-300 ease-editorial hover:text-creme"
    >
      {children}
    </LocaleLink>
  )
}

/** Mesmo traço do `FooterLink`, para um destino FORA da vitrine. */
function ExternalFooterLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <a
      href={href}
      className="link-underline inline-flex min-h-11 items-center text-xs font-light text-creme/65 transition-colors duration-300 ease-editorial hover:text-creme"
    >
      {children}
    </a>
  )
}

function ColumnTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-6 text-nano font-medium uppercase tracking-caps-xwide text-creme/80">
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
  platformUrl,
  labels,
}: SiteFooterProps) {
  const phone = formatPhone(whatsappNumber)

  return (
    <footer className="border-t border-creme/10 bg-tinta">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 pb-10 pt-14 md:pt-20 md:grid-cols-2 md:px-12 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <p className="font-heading text-[1.375rem] font-light text-creme">
            {storeName}
          </p>
          <p className="mt-1 text-[0.5625rem] font-medium uppercase tracking-[0.4em] text-dourado-claro">
            Floricultura artesanal
          </p>
          {verified && (
            <p className="mt-3 inline-flex rounded-full border border-musgo/50 px-3 py-1 text-nano font-semibold uppercase tracking-wider text-creme">
              Loja verificada
            </p>
          )}
          <p className="mt-6 max-w-xs text-sm leading-prose text-creme/70">
            {tagline?.trim() || labels.tagline}
          </p>
        </div>

        <nav aria-label={labels.nav}>
          <ColumnTitle>{labels.navTitle}</ColumnTitle>
          <ul className="flex flex-col">
            {NAV_COLUMN.map((link) => (
              <li key={link.href}>
                <FooterLink href={link.href}>{labels[link.key]}</FooterLink>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <ColumnTitle>{labels.contactTitle}</ColumnTitle>
          <ul className="flex flex-col gap-3 text-sm font-light text-creme/75">
            {phone && (
              <li>
                <a
                  href={`https://wa.me/${(whatsappNumber ?? '').replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-underline inline-flex min-h-11 items-center transition-colors duration-300 ease-editorial hover:text-creme"
                >
                  {phone}
                </a>
              </li>
            )}
            {address?.trim() && <li className="leading-prose">{address}</li>}
            {!phone && !address?.trim() && <li>{labels.contactFallback}</li>}
          </ul>

          {(instagramUrl || facebookUrl) && (
            <ul className="mt-4 flex gap-1">
              {instagramUrl && (
                <li>
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${storeName} — Instagram`}
                    className="inline-flex size-11 items-center justify-center text-creme/65 transition-colors duration-300 ease-editorial hover:text-dourado-claro"
                  >
                    <Camera className="size-5" strokeWidth={1.5} />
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
                    className="inline-flex size-11 items-center justify-center text-creme/65 transition-colors duration-300 ease-editorial hover:text-dourado-claro"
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
          <p className="whitespace-pre-line text-sm font-light leading-prose text-creme/75">
            {hours?.trim() || labels.hoursFallback}
          </p>
        </div>
      </div>

      <div className="border-t border-creme/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-6 text-xs text-creme/65 md:flex-row md:items-center md:justify-between md:px-12">
          <p>{labels.copyright}</p>
          <nav className="flex flex-wrap items-center gap-x-6">
            <FooterLink href="/privacidade">{labels.privacy}</FooterLink>
            {/*
              Estes dois saem da vitrine, e por isso são <a> e não LocaleLink.
              A plataforma vive em OUTRO host (a URL chega pronta do servidor);
              o painel é um aplicativo à parte, sem prefixo de idioma — carregar
              a página inteira aqui é o comportamento certo, e ainda evita que a
              vitrine faça prefetch do bundle do admin.

              O rodapé da loja anunciar a plataforma foi decisão explícita: o
              custo é de white-label (o visitante descobre que a floricultura
              roda num template), a troca é ter sempre uma saída visível para a
              página inicial do sistema e para o painel.
            */}
            <ExternalFooterLink href={platformUrl}>
              {labels.platform}
            </ExternalFooterLink>
            <ExternalFooterLink href="/admin">
              {labels.admin}
            </ExternalFooterLink>
          </nav>
        </div>
      </div>
    </footer>
  )
}
