import type { Metadata, Viewport } from 'next'
import { getLocale } from 'next-intl/server'
import { ConsentAwareAnalytics } from '@/components/site/consent-aware-analytics'
import { WebVitalsReporter } from '@/components/site/web-vitals-reporter'
import localFont from 'next/font/local'
import './globals.css'

// Nonces CSP são únicos por request; páginas estáticas reutilizariam HTML com
// nonce antigo e não poderiam evoluir de report-only para enforcement.
export const dynamic = 'force-dynamic'

/*
 * Pares de fontes do tema por loja. Todos declarados aqui (o next/font exige
 * declaração estática), mas o navegador só baixa a fonte do par ATIVO — os
 * demais viram apenas @font-face não referenciados.
 *
 * Por isso `preload: false` em TODAS. Com o padrão (`true`) o Next manda um
 * `<link rel=preload>` e um header `Link` para cada fonte em cada página: o
 * navegador baixava as 16, e o header passou dos 4 KB que o nginx aceita por
 * padrão — floruna.com.br respondeu 502 em 26/10/2026 quando as fontes da
 * plataforma entraram.
 *
 * Os arquivos ficam em `app/fonts/` (subset latin do Google Fonts), e não no
 * `next/font/google`: esse baixa as fontes do Google DURANTE o build, e uma
 * falha de rede lá derrubava o deploy inteiro. Quase todas são variáveis — um
 * arquivo por estilo cobre a faixa de pesos; a Lato é a única estática.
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
const ebGaramond = localFont({
  preload: false,
  variable: '--font-garamond',
  src: [
    { path: './fonts/eb-garamond.woff2', weight: '400 700', style: 'normal' },
    { path: './fonts/eb-garamond-italic.woff2', weight: '400 700', style: 'italic' },
  ],
  adjustFontFallback: 'Times New Roman',
  display: 'swap',
})

const lato = localFont({
  preload: false,
  variable: '--font-lato',
  src: [
    { path: './fonts/lato-300.woff2', weight: '300', style: 'normal' },
    { path: './fonts/lato-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/lato-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
})

const playfair = localFont({
  preload: false,
  variable: '--font-playfair',
  src: './fonts/playfair-display.woff2',
  weight: '400 700',
  // Playfair Display não tem 300 — o par "elegante" usa 400 nos títulos.
  adjustFontFallback: 'Times New Roman',
  display: 'swap',
})

const inter = localFont({
  preload: false,
  variable: '--font-inter',
  src: './fonts/inter.woff2',
  weight: '300 700',
  display: 'swap',
})

const montserrat = localFont({
  preload: false,
  variable: '--font-montserrat',
  src: './fonts/montserrat.woff2',
  weight: '300 700',
  display: 'swap',
})

const nunitoSans = localFont({
  preload: false,
  variable: '--font-nunito',
  src: './fonts/nunito-sans.woff2',
  weight: '300 700',
  display: 'swap',
})

const lora = localFont({
  preload: false,
  variable: '--font-lora',
  src: './fonts/lora.woff2',
  weight: '400 700',
  // Lora não tem 300 — o par "clássico" usa 400 nos títulos.
  adjustFontFallback: 'Times New Roman',
  display: 'swap',
})

const sourceSans = localFont({
  preload: false,
  variable: '--font-source-sans',
  src: './fonts/source-sans-3.woff2',
  weight: '300 700',
  display: 'swap',
})

/*
 * Famílias do par "editorial" e do par "urbano" — as duas entraram para o
 * banner poder usar um par diferente do site (`heroFontPreset`).
 *
 * Libre Baskerville não publica 300: o arquivo variável vai de 400 a 700.
 * Declarar pesos inexistentes é exatamente o que faz o navegador sintetizar e
 * deslocar os acentos, então a faixa abaixo é a real, e o par usa 400 nos
 * títulos.
 */
const libreBaskerville = localFont({
  preload: false,
  variable: '--font-libre-baskerville',
  src: [
    { path: './fonts/libre-baskerville.woff2', weight: '400 700', style: 'normal' },
    { path: './fonts/libre-baskerville-italic.woff2', weight: '400 700', style: 'italic' },
  ],
  adjustFontFallback: 'Times New Roman',
  display: 'swap',
})

const oswald = localFont({
  preload: false,
  variable: '--font-oswald',
  src: './fonts/oswald.woff2',
  weight: '300 700',
  // Condensada com face 300 REAL — nada de peso sintetizado nos diacríticos.
  display: 'swap',
})

/*
 * Par do site de vendas da plataforma (`.platform-shell` no globals.css) — não
 * entra nos presets de loja. Fraunces vem com os eixos SOFT e WONK porque é
 * deles que sai o desenho do redesign; o arquivo é maior, mas só é baixado
 * nas páginas da plataforma.
 */
const fraunces = localFont({
  preload: false,
  variable: '--font-fraunces',
  src: './fonts/fraunces.woff2',
  weight: '300 600',
  adjustFontFallback: 'Times New Roman',
  display: 'swap',
})

const dmSans = localFont({
  preload: false,
  variable: '--font-dm-sans',
  src: './fonts/dm-sans.woff2',
  weight: '300 700',
  display: 'swap',
})

const FONT_VARIABLES = [
  fraunces.variable,
  dmSans.variable,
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
