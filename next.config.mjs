import { withSentryConfig } from '@sentry/nextjs'

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    deviceSizes: [375, 640, 768, 1024, 1280, 1536],
    imageSizes: [64, 96, 128, 160, 256, 320],
    formats: ['image/avif', 'image/webp'],
    // Allow S3-hosted images if S3_BASE_URL is set
    remotePatterns: process.env.S3_BASE_URL
      ? [{ protocol: 'https', hostname: new URL(process.env.S3_BASE_URL).hostname }]
      : [],
  },
}

export default withSentryConfig(nextConfig, {
  // Sentry is silently disabled when SENTRY_DSN is not set
  silent: true,
  // Only upload source maps in CI to avoid slowing down local builds
  disableServerWebpackPlugin: !process.env.CI,
  disableClientWebpackPlugin: !process.env.CI,
})
