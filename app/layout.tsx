import type { Metadata, Viewport } from 'next'
import { getLocale } from 'next-intl/server'
import { ConsentAwareAnalytics } from '@/components/site/consent-aware-analytics'
import { WebVitalsReporter } from '@/components/site/web-vitals-reporter'
import {
  EB_Garamond,
  Inter,
  Lato,
  Libre_Baskerville,
  Lora,
  Montserrat,
  Nunito_Sans,
  Oswald,
  Playfair_Display,
  Source_Sans_3,
} from 'next/font/google'
import './globals.css'

// Nonces CSP são únicos por request; páginas estáticas reutilizariam HTML com
// nonce antigo e não poderiam evoluir de report-only para enforcement.
export const dynamic = 'force-dynamic'

/*
 * Pares de fontes do tema por loja. Todos declarados aqui (o next/font exige
 * declaração estática), mas o navegador só baixa a fonte do par ATIVO — os
 * demais viram apenas @font-face não referenciados.
 *
 * O peso 300 é OBRIGATÓRIO em toda fonte de título: o design system aplica
 * `font-weight: 300` nos headings e, sem a face real, o navegador sintetiza o
 * peso — a síntese reposiciona diacríticos e quebra acentos ("Buquês" saía com
 * o circunflexo deslocado).
 */
/*
 * EB Garamond, e não Cormorant Garamond: a Cormorant desenha o circunflexo e a
 * crase DESTACADOS da letra em corpo de display — "Buquês" e "à mão" saem com
 * o acento flutuando, o que num site em português lê como fonte quebrada.
 * A EB Garamond tem o mesmo caráter de Garamond antigo com diacríticos
 * corretamente ancorados. (Comparação feita lado a lado no navegador.)
 */
const ebGaramond = EB_Garamond({
  variable: '--font-garamond',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  display: 'swap',
})

const lato = Lato({
  variable: '--font-lato',
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  display: 'swap',
})

const playfair = Playfair_Display({
  variable: '--font-playfair',
  subsets: ['latin'],
  // Playfair Display não tem 300 — o par "elegante" usa 400 nos títulos.
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  display: 'swap',
})

const montserrat = Montserrat({
  variable: '--font-montserrat',
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
})

const nunitoSans = Nunito_Sans({
  variable: '--font-nunito',
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  display: 'swap',
})

const lora = Lora({
  variable: '--font-lora',
  subsets: ['latin'],
  // Lora não tem 300 — o par "clássico" usa 400 nos títulos.
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

const sourceSans = Source_Sans_3({
  variable: '--font-source-sans',
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  display: 'swap',
})

/*
 * Famílias do par "editorial" e do par "urbano" — as duas entraram para o
 * banner poder usar um par diferente do site (`heroFontPreset`).
 *
 * Libre Baskerville não publica 300 nem 500: só 400 e 700. Declarar pesos
 * inexistentes é exatamente o que faz o navegador sintetizar e deslocar os
 * acentos, então a lista abaixo é a real, e o par usa 400 nos títulos.
 */
const libreBaskerville = Libre_Baskerville({
  variable: '--font-libre-baskerville',
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  display: 'swap',
})

const oswald = Oswald({
  variable: '--font-oswald',
  subsets: ['latin'],
  // Condensada com face 300 REAL — nada de peso sintetizado nos diacríticos.
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
})

const FONT_VARIABLES = [
  ebGaramond.variable,
  lato.variable,
  playfair.variable,
  inter.variable,
  montserrat.variable,
  nunitoSans.variable,
  lora.variable,
  sourceSans.variable,
  libreBaskerville.variable,
  oswald.variable,
].join(' ')

export const metadata: Metadata = {
  title: {
    default: 'Floruna — a plataforma para floriculturas',
    template: '%s · Floruna',
  },
  description:
    'Buquês românticos, arranjos para eventos e presentes floridos feitos à mão. Entrega com carinho e pagamento via Pix.',
  generator: 'v0.app',
  openGraph: {
    title: 'Floruna — a plataforma para floriculturas',
    description:
      'Buquês românticos, arranjos para eventos e presentes floridos feitos à mão.',
    type: 'website',
    locale: 'pt_BR',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#7a2e3d',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  /*
   * `lang` acompanha o idioma resolvido, e não fica cravado em pt-BR.
   *
   * Não é detalhe: é ele que diz ao leitor de tela qual voz usar, ao browser
   * como hifenizar e ao Google em que idioma a página está. Uma vitrine em
   * inglês servida com `lang="pt-BR"` é lida em voz portuguesa, palavra por
   * palavra.
   */
  const locale = await getLocale()

  return (
    <html lang={locale} className={`${FONT_VARIABLES} bg-background`}>
      <body className="font-sans antialiased">
        {children}
        <WebVitalsReporter />
        {process.env.NODE_ENV === 'production' && <ConsentAwareAnalytics />}
      </body>
    </html>
  )
}
