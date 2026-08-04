import type { Metadata } from 'next'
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
  const host = await getTenantHost()
  const settings = await settingsRepository.getCached(host).catch(() => null)

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <SectionHeading
        eyebrow="Sob medida"
        title="Monte sua cesta personalizada"
        description="Cada pedido personalizado é montado à mão pela nossa equipe. Conte como você imagina e enviamos um orçamento — sem compromisso."
      />

      <div className="mt-10">
        <CustomOrderForm whatsappNumber={settings?.whatsappNumber} />
      </div>
    </div>
  )
}
