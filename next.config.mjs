import { withSentryConfig } from '@sentry/nextjs'

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  output: 'standalone',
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

export default withSentryConfig(nextConfig, {
  silent: true,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Skip source-map upload unless SENTRY_AUTH_TOKEN is explicitly set.
  // This keeps local builds and CI (without the token) fast and error-free.
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
})
