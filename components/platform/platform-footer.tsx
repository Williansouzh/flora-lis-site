import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { PLATFORM_BASE, PLATFORM_NAME } from '@/lib/platform-host'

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
    <footer className="mx-auto w-full max-w-7xl px-5 pb-[1.375rem] pt-12 md:px-12">
      <div className="grid grid-cols-2 gap-8 md:grid-cols-[2fr_1fr_1fr] md:gap-[3.75rem]">
        <div className="col-span-2 md:col-span-1">
          <p className="mb-6 font-heading text-[1.875rem] font-medium leading-none tracking-[-0.06em] text-vinho md:text-[2.125rem]">
            {PLATFORM_NAME.toLowerCase()}
          </p>
          <p className="max-w-[22rem] text-sm">
            A loja virtual da sua floricultura: catálogo, pedidos com Pix,
            entrega por CEP e um painel que você entende no primeiro dia.
          </p>
        </div>

        {COLUMNS.map((column) => (
          <nav key={t(column.title)} aria-label={t(column.title)}>
            <h2 className="mb-6 font-sans text-[0.6875rem] font-bold uppercase tracking-[0.16em]">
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
                    className="inline-block py-1 text-[0.8125rem] underline-offset-[5px] hover:text-vinho hover:underline"
                  >
                    {t(link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <p className="mt-9 border-t border-border pt-5 text-[0.6875rem] md:mt-12">
        {`© ${year} ${PLATFORM_NAME}. Feito para quem vive de flores.`}
      </p>
    </footer>
  )
}
