import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { PLATFORM_BASE } from '@/lib/platform-host'

/**
 * Rodapé do site de vendas do SaaS.
 *
 * É AQUI que moram os links de plataforma (conhecer, preços, entrar no painel)
 * — e não no rodapé das vitrines. Na loja de um cliente, esses links contam ao
 * visitante que a floricultura é um template; aqui eles são o próprio produto.
 */
const COLUMNS = [
  {
    title: 'platform',
    links: [
      { href: '/', key: 'home' },
      { href: '/precos', key: 'pricing' },
      { href: '/cadastro', key: 'signUp' },
      { href: '/privacidade', key: 'privacy' },
    ],
  },
  {
    title: 'yourStore',
    links: [
      { href: '/admin/login', key: 'signIn' },
      { href: '/admin/recuperar-senha', key: 'recover' },
    ],
  },
] as const

export function PlatformFooter() {
  const t = useTranslations('platform.footer')
  const year = new Date().getFullYear()

  return (
    <footer className="border-t border-creme/10 bg-tinta">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 pb-10 pt-20 md:grid-cols-[2fr_1fr_1fr] md:px-12">
        <div>
          <p className="font-heading text-[1.375rem] font-light text-creme">
            Flora &amp; Lis
          </p>
          <p className="mt-1 text-[0.4375rem] font-medium uppercase tracking-[0.5em] text-dourado-claro">
            Plataforma para floriculturas
          </p>
          <p className="mt-6 max-w-xs text-xs leading-[1.8] text-creme/65">
            A loja virtual da sua floricultura: catálogo, pedidos com Pix,
            entrega por CEP e um painel que você entende no primeiro dia.
          </p>
        </div>

        {COLUMNS.map((column) => (
          <nav key={t(column.title)} aria-label={t(column.title)}>
            <h2 className="mb-6 text-[0.625rem] font-medium uppercase tracking-[0.3em] text-pedra">
              {t(column.title)}
            </h2>
            <ul className="flex flex-col gap-3">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={
                      // /admin não é página da plataforma: nunca leva prefixo.
                      link.href.startsWith('/admin')
                        ? link.href
                        : `${PLATFORM_BASE}${link.href}`
                    }
                    className="link-underline text-xs font-light text-creme/70 transition-colors duration-300 ease-editorial hover:text-creme"
                  >
                    {t(link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-creme/10">
        <p className="mx-auto max-w-7xl px-6 py-8 text-[0.625rem] text-creme/55 md:px-12">
          {/* Expressão única: com texto JSX ao lado de `&amp;`, o espaço
              entre {year} e o nome era descartado ("© 2026Flora & Lis"). */}
          {`© ${year} Flora & Lis. Feito para quem vive de flores.`}
        </p>
      </div>
    </footer>
  )
}
