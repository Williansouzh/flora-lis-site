import { getTenantHost } from '@/lib/api/public-cache'
import { tenantRepository } from '@/lib/repositories'
import { pageMetadata } from '@/lib/seo/page-meta'
import { getTranslations } from 'next-intl/server'
import { LocaleLink } from '@/components/i18n/locale-link'
import { SectionHeading } from '@/components/shared/section-heading'
import { Button } from '@/components/ui/button'
import { SmartImage } from '@/components/ui/smart-image'
import { ScrollReveal } from '@/components/ui/scroll-reveal'

export const generateMetadata = () => pageMetadata('about')

const VALUE_KEYS = ['fresh', 'handmade', 'care'] as const

export default async function SobrePage() {
  const tp = await getTranslations('storefront.pages.about')
  const store = await getTenantHost()
    .then((host) => tenantRepository.currentCached(host))
    .catch(() => null)
  const storeName = store?.name ?? ''
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <div className="grid items-center gap-10 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <SectionHeading
            align="left"
            eyebrow={tp('eyebrow')}
            title={tp('title')}
          />
          <p className="text-pretty leading-relaxed text-muted-foreground">
            {tp('intro', { store: storeName })}
          </p>
          <p className="text-pretty leading-relaxed text-muted-foreground">
            {tp('custom')}
          </p>
          <div>
            <Button asChild size="lg">
              <LocaleLink href="/produtos">{tp('cta')}</LocaleLink>
            </Button>
          </div>
        </div>

        <ScrollReveal
          variant="clip"
          className="relative aspect-[4/3] overflow-hidden bg-muted"
        >
          <SmartImage
            src="/images/sobre.png"
            alt={tp('imageAlt')}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="parallax-media object-cover"
          />
        </ScrollReveal>
      </div>

      <div className="mt-20 grid gap-6 md:grid-cols-3">
        {VALUE_KEYS.map((key) => (
          <div key={key} className="border border-border bg-card p-6">
            <h3 className="font-serif text-xl text-foreground">
              {tp(`values.${key}.title`)}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {tp(`values.${key}.description`)}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
