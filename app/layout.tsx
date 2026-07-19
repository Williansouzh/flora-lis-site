import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import {
  Cormorant_Garamond,
  Inter,
  Lato,
  Lora,
  Montserrat,
  Nunito_Sans,
  Playfair_Display,
  Source_Sans_3,
} from 'next/font/google'
import './globals.css'

/*
 * Pares de fontes do tema por loja. Todos declarados aqui (o next/font exige
 * declaração estática), mas o navegador só baixa a fonte do par ATIVO — os
 * demais viram apenas @font-face não referenciados.
 */
const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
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
  weight: ['400', '500', '600', '700'],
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
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

const sourceSans = Source_Sans_3({
  variable: '--font-source-sans',
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  display: 'swap',
})

const FONT_VARIABLES = [
  cormorant.variable,
  lato.variable,
  playfair.variable,
  inter.variable,
  montserrat.variable,
  nunitoSans.variable,
  lora.variable,
  sourceSans.variable,
].join(' ')

export const metadata: Metadata = {
  title: {
    default: 'Flora & Lis — Floricultura artesanal',
    template: '%s · Flora & Lis',
  },
  description:
    'Buquês românticos, arranjos para eventos e presentes floridos feitos à mão. Entrega com carinho e pagamento via Pix.',
  generator: 'v0.app',
  openGraph: {
    title: 'Flora & Lis — Floricultura artesanal',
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className={`${FONT_VARIABLES} bg-background`}>
      <body className="font-sans antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
