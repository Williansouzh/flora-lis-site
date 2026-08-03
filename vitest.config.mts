import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname) } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.{test,spec}.{ts,tsx}'],
    exclude: ['api/**', 'e2e/**', 'node_modules/**', '.next/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      include: [
        'components/checkout/hooks/**/*.{ts,tsx}',
        'components/checkout/checkout-date.ts',
        'components/checkout/checkout-extras.tsx',
        'components/checkout/checkout-core-sections.tsx',
        'components/admin/onboarding/onboarding-model.ts',
        'components/admin/onboarding/use-onboarding-wizard.ts',
        'components/admin/onboarding/onboarding-steps.tsx',
        'components/admin/appearance/layout-picker-primitives.tsx',
        'components/admin/appearance/layout-content-pickers.tsx',
        'components/admin/appearance/layout-pickers.tsx',
        'components/admin/campaigns/campaign-model.ts',
        'components/admin/campaigns/use-campaign-form.ts',
        'components/admin/campaigns/campaign-controls.tsx',
        'components/admin/campaigns-manager.tsx',
        'components/admin/platform/platform-fetcher.ts',
        'components/admin/platform/tenant-users.tsx',
        'components/admin/platform/delete-tenant-modal.tsx',
        'components/admin/platform/tenant-row.tsx',
        'components/admin/platform-manager.tsx',
        'lib/validations/checkout.ts',
        'store/checkout-ui-store.ts',
      ],
      thresholds: { statements: 60, branches: 60, functions: 60, lines: 60 },
    },
  },
})
