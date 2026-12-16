import { Fragment, type ReactNode } from 'react'
import { storiesLabelsFrom } from '@/lib/i18n/stories-labels'
import { getTranslations } from 'next-intl/server'
import {
  campaignRepository,
  eventRepository,
  metricsRepository,
  productRepository,
  reviewRepository,
  settingsRepository,
  tenantRepository,
} from '@/lib/repositories'
import {
  layoutValue,
  mergeHomeSections,
  type HomeSectionKey,
} from '@/types/settings'
import { getTenantHost } from '@/lib/api/public-cache'
import { STORE_NAME } from '@/lib/constants'
import { Hero } from '@/components/home/hero'
import { CampaignCollection } from '@/components/home/campaign-collection'
import { Manifesto } from '@/components/home/manifesto'
import { DailyPick } from '@/components/home/daily-pick'
import { StoriesCarousel } from '@/components/home/stories-carousel'
import { Collections } from '@/components/home/collections'
import { Stats } from '@/components/home/stats'
import { FeaturedProducts } from '@/components/home/featured-products'
import { buildFlowerSlides } from '@/lib/flower-slides'
import { isFlowerStyle } from '@/lib/flower-theme'
import { Process } from '@/components/home/process'
import { EventsTeaser } from '@/components/home/events-teaser'
import { Testimonials } from '@/components/home/testimonials'
import { HomeCta } from '@/components/home/cta'
import { StoreJsonLd } from '@/components/site/store-json-ld'

export default async function HomePage() {
  const tp = await getTranslations('storefront.pages.home')
  const th = await getTranslations('storefront.home')
  const host = await getTenantHost()
  const [
    featured,
    allEvents,
    settings,
    store,
    stats,
    dailyPick,
    active,
    review,
  ] = await Promise.all([
    productRepository
      .findAll({ onlyActive: true, onlyFeatured: true })
      .catch(() => []),
    eventRepository.findAll(true).catch(() => []),
    settingsRepository.getCached(host).catch(() => null),
    tenantRepository.currentCached(host).catch(() => null),
    // Números da loja: falha aqui não pode derrubar a home — a seção some.
    metricsRepository.getStorefrontStats().catch(() => null),
    productRepository.dailyPick().catch(() => null),
    campaignRepository.activeCached(host).catch(() => null),
    // Depoimento: a melhor avaliação real da loja. Sem nenhuma, cai no modelo.
    reviewRepository.getFeaturedCached(host).catch(() => null),
  ])
  const events = allEvents.slice(0, 3)
  const theme = settings?.theme
  const storeName = store?.name ?? STORE_NAME
  const campaign = active?.campaign ?? null
  const campaignProducts = active?.products ?? []
  const heroStyle = isFlowerStyle(campaign?.layout) ? campaign.layout : theme?.heroStyle
  // Slides de buquês: os produtos da campanha, ou os destaques da loja. Só monta se o layout pede.
  const flowerSlides =
    heroStyle === 'flor_slides'
      ? await buildFlowerSlides(
          campaignProducts.length > 1 ? campaignProducts : featured,
          campaign?.accentColor || theme?.primaryColor,
        )
      : undefined

  // Ordem e visibilidade das seções vêm da configuração da loja (painel
  // "Aparência"), completadas com as seções lançadas depois do último salvamento.
  const sections = mergeHomeSections(settings?.homeSections)

  /*
   * Os destaques preenchem linhas CHEIAS na densidade escolhida pela loja:
   * numa grade de 3 colunas, 4 cards deixariam um órfão sozinho na segunda
   * linha — o tipo de detalhe que faz a home parecer quebrada.
   */
  const featuredCount = layoutValue(theme, 'productGridColumns') === '3' ? 3 : 4

  const render: Record<HomeSectionKey, () => ReactNode> = {
    hero: () => (
      <>
        <Hero
          title={campaign?.heroTitle || theme?.heroTitle}
          subtitle={campaign?.heroSubtitle || theme?.heroSubtitle}
          image={campaign?.heroImage || theme?.heroImage}
          /*
           * Campanha com layout "em flor" veste o banner com o gradiente da cor
           * DELA; sem campanha, vale o estilo escolhido pela loja.
           */
          style={isFlowerStyle(campaign?.layout) ? campaign.layout : theme?.heroStyle}
          flowerAccent={campaign?.accentColor || theme?.primaryColor}
          flowerSlides={flowerSlides}
          underHeader
          storeName={storeName}
          /*
           * Campanha ativa manda; senão vale o que a loja escreveu; e por
           * último a frase da loja. Sem nada disso o banner não mostra linha
           * nenhuma — antes caía num "Floricultura artesanal" fixo, que TODA
           * loja da plataforma exibia, de qualquer segmento.
           */
          eyebrow={campaign?.name || theme?.heroEyebrow || theme?.tagline}
          ctaLabel={campaign?.ctaLabel || theme?.heroCtaLabel || undefined}
          ctaHref={
            campaign
              ? campaign.ctaHref || `/campanha/${campaign.slug}`
              : theme?.heroCtaHref || undefined
          }
          secondaryCta={theme && layoutValue(theme, 'heroSecondaryCta')}
          secondaryCtaLabel={theme?.heroSecondaryCtaLabel}
          secondaryCtaHref={theme?.heroSecondaryCtaHref}
          align={theme && layoutValue(theme, 'heroAlign')}
          verticalAlign={theme && layoutValue(theme, 'heroVerticalAlign')}
          height={theme && layoutValue(theme, 'heroHeight')}
          titleAccent={theme && layoutValue(theme, 'heroTitleAccent')}
        />
        {campaign && (
          <CampaignCollection
            title={campaign.collectionTitle}
            products={campaignProducts}
            href={`/campanha/${campaign.slug}`}
          />
        )}
      </>
    ),
    dailyPick: () => (dailyPick ? <DailyPick pick={dailyPick} /> : null),
    manifesto: () => (
      <Manifesto
        quote={theme?.manifestoText}
        author={storeName}
        tagline={theme?.tagline}
      />
    ),
    collections: () => (
      <Collections
        layout={layoutValue(theme, 'collectionsLayout')}
        images={theme?.collectionImages}
      />
    ),
    stats: () => (stats ? <Stats stats={stats} storeName={storeName} /> : null),
    featured: () => (
      <FeaturedProducts products={featured.slice(0, featuredCount)} />
    ),
    process: () => <Process />,
    stories: () => (
      <StoriesCarousel
        labels={storiesLabelsFrom(th, storeName)}
        layout={layoutValue(theme, 'storiesLayout')}
        images={theme?.storyImages}
      />
    ),
    events: () => <EventsTeaser events={events} />,
    testimonials: () =>
      review ? (
        <Testimonials
          quote={review.text}
          author={review.customerName}
          location={tp('verified')}
        />
      ) : (
        <Testimonials />
      ),
    cta: () => (
      <HomeCta
        storeName={storeName}
        title={theme?.ctaTitle}
        subtitle={theme?.ctaSubtitle}
      />
    ),
  }

  return (
    <>
      <StoreJsonLd />
      {sections
        .filter((s) => s.enabled && s.key in render)
        .map((s) => (
          <Fragment key={s.key}>{render[s.key]()}</Fragment>
        ))}
    </>
  )
}
