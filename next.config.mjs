import { withSentryConfig } from '@sentry/nextjs'
import createNextIntlPlugin from 'next-intl/plugin'

/*
 * O plugin só aponta o next-intl para `i18n/request.ts`. Não usamos a camada
 * de routing dele (createMiddleware/defineRouting): quem roteia é o proxy.ts.
 */
const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

const sentrySourceMapsEnabled = Boolean(
  process.env.SENTRY_AUTH_TOKEN &&
    process.env.SENTRY_ORG &&
    process.env.SENTRY_PROJECT,
)

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  output: 'standalone',
  // Sharp (validação/conversão de upload) carrega uma lib nativa (libvips) que
  // vive num pacote irmão do binário `.node`. O trace do `output: standalone`
  // traz o `.node` mas não o `.so`, e o `dlopen` falha em runtime (upload 500).
  // Força TODOS os pacotes @img (sharp + libvips, qualquer plataforma/versão)
  // para o trace da rota de upload. Glob por versão = à prova de bump.
  outputFileTracingIncludes: {
    '/api/admin/upload': ['./node_modules/.pnpm/@img+*/**/*'],
  },
  images: {
    deviceSizes: [375, 640, 768, 1024, 1280, 1536],
    imageSizes: [64, 96, 128, 160, 256, 320],
    formats: ['image/avif', 'image/webp'],
    // Allow S3-hosted images when S3_BASE_URL is configured
    remotePatterns: process.env.S3_BASE_URL
      ? [{ protocol: 'https', hostname: new URL(process.env.S3_BASE_URL).hostname }]
      : [],
  },
}

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !sentrySourceMapsEnabled,
  telemetry: false,
  sourcemaps: {
    // Upload só liga com o trio completo. Quando configurado, qualquer falha
    // continua quebrando o build para não publicar uma release sem símbolos.
    disable: !sentrySourceMapsEnabled,
  },
  release: {
    name: process.env.SENTRY_RELEASE ?? process.env.GIT_SHA,
  },
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
})
