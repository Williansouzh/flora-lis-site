import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { customOrderLabels } from '@/lib/i18n/server-labels'
import {
  CUSTOM_ORDER_BUDGET_RANGES,
  CUSTOM_ORDER_COLOR_PALETTES,
  CUSTOM_ORDER_CONTAINERS,
  CUSTOM_ORDER_FLOWER_PREFERENCES,
  CUSTOM_ORDER_OCCASIONS,
  CUSTOM_ORDER_RIBBON_PRESETS,
  CUSTOM_ORDER_SIZES,
  CUSTOM_ORDER_STATUSES,
} from '@/types/custom-order'
import { settingsRepository } from '@/lib/repositories'
import { getTenantHost } from '@/lib/api/public-cache'
import { SectionHeading } from '@/components/shared/section-heading'
import { CustomOrderForm } from '@/components/site/custom-order-form'

export const metadata: Metadata = {
  title: 'Monte sua cesta personalizada',
  description:
    'Descreva a cesta ou o arranjo que você imagina — recipiente, flores, cores e orçamento — e receba um orçamento sob medida.',
}

export default async function CustomOrderPage() {
  const tp = await getTranslations('storefront.pages.customOrder')
  const host = await getTenantHost()
  const [settings, labels] = await Promise.all([
    settingsRepository.getCached(host).catch(() => null),
    customOrderLabels({
      occasion: CUSTOM_ORDER_OCCASIONS,
      container: CUSTOM_ORDER_CONTAINERS,
      size: CUSTOM_ORDER_SIZES,
      colorPalette: CUSTOM_ORDER_COLOR_PALETTES,
      flowerPreference: CUSTOM_ORDER_FLOWER_PREFERENCES,
      budget: CUSTOM_ORDER_BUDGET_RANGES,
      status: CUSTOM_ORDER_STATUSES,
      ribbonPreset: CUSTOM_ORDER_RIBBON_PRESETS,
    }),
  ])

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <SectionHeading
        eyebrow={tp('eyebrow')}
        title={tp('title')}
        description={tp('description')}
      />

      <div className="mt-10">
        <CustomOrderForm
          whatsappNumber={settings?.whatsappNumber}
          labels={labels}
        />
      </div>
    </div>
  )
}
