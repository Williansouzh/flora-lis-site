'use client'

import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { storiesLabelsFrom } from '@/lib/i18n/stories-labels'
import { useTranslations } from 'next-intl'
import type { FloriEvent } from '@/types/event'
import type { Product } from '@/types/product'
import {
  HERO_STYLE_UNDER_HEADER,
  layoutValue,
  mergeHomeSections,
  type HomeSection,
  type HomeSectionKey,
  type StoreTheme,
} from '@/types/settings'
import { loadingValue } from '@/types/loading'
import { StoreThemeStyle } from '@/components/site/store-theme-style'
import { SiteHeader } from '@/components/layout/site-header'
import {
  useSiteFooterLabels,
  useSiteHeaderLabels,
} from '@/components/layout/use-site-header-labels'
import { SiteFooter } from '@/components/layout/site-footer'
import { Hero } from '@/components/home/hero'
import { Manifesto } from '@/components/home/manifesto'
import { Collections } from '@/components/home/collections'
import { FeaturedProducts } from '@/components/home/featured-products'
import { Process } from '@/components/home/process'
import { StoriesCarousel } from '@/components/home/stories-carousel'
import { EventsTeaser } from '@/components/home/events-teaser'
import { Testimonials } from '@/components/home/testimonials'
import { HomeCta } from '@/components/home/cta'

/**
 * Prévia da home dentro do <iframe> da tela Aparência.
 *
 * Renderiza os MESMOS componentes de `components/home/*` da vitrine — não uma
 * imitação. Isso é possível porque nenhum deles fala com o servidor: todos
 * recebem dados por prop (os dois que importam de `lib/repositories` importam
 * só o TIPO, que some na compilação). Uma prévia com markup próprio começaria
 * fiel e passaria a mentir na primeira vez que a vitrine mudasse.
 *
 * O tema rascunho chega por postMessage do painel; os dados vêm do servidor uma
 * única vez. Por isso mexer numa cor não custa round-trip nenhum.
 */

/** Contrato da mensagem. O `type` evita reagir a postMessage de terceiros. */
export const PREVIEW_MESSAGE = 'flora:appearance-preview'
export const PREVIEW_READY = 'flora:appearance-preview-ready'

export interface PreviewDraft {
  theme: StoreTheme
  sections: HomeSection[]
}

interface PreviewMessage {
  type: typeof PREVIEW_MESSAGE
  draft: PreviewDraft
}

function isPreviewMessage(data: unknown): data is PreviewMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: unknown }).type === PREVIEW_MESSAGE
  )
}

export function PreviewCanvas({
  storeName,
  products,
  events,
}: {
  storeName: string
  products: Product[]
  events: FloriEvent[]
}) {
  const ta = useTranslations('admin.appearance')
  const [draft, setDraft] = useState<PreviewDraft | null>(null)

  useEffect(() => {
    /*
     * O "pronto" é REPETIDO até o rascunho chegar, e não anunciado uma vez.
     *
     * `postMessage` não tem confirmação: um READY emitido antes de o painel
     * ter o listener no ar se perde em silêncio, e a prévia fica presa em
     * "Carregando…" para sempre — sem erro no console, sem requisição
     * falhando, sem nada a depurar. Reanunciar torna a ponte indiferente à
     * ordem em que os dois lados montam.
     */
    let announcer: ReturnType<typeof setInterval> | null = null
    const stopAnnouncing = () => {
      if (announcer) {
        clearInterval(announcer)
        announcer = null
      }
    }

    function onMessage(event: MessageEvent) {
      // Mesma origem, sempre: o painel e a prévia moram no mesmo host.
      if (event.origin !== window.location.origin) return
      if (!isPreviewMessage(event.data)) return
      stopAnnouncing()
      setDraft(event.data.draft)
    }

    const announce = () =>
      window.parent?.postMessage(
        { type: PREVIEW_READY },
        window.location.origin,
      )

    window.addEventListener('message', onMessage)
    announce()
    announcer = setInterval(announce, 500)

    return () => {
      stopAnnouncing()
      window.removeEventListener('message', onMessage)
    }
  }, [])

  if (!draft) {
    return (
      <div className="grid min-h-dvh place-items-center bg-creme">
        <p className="text-sm text-texto-suave">{ta('preview.loading')}</p>
      </div>
    )
  }

  return (
    <PreviewHome
      draft={draft}
      storeName={storeName}
      products={products}
      events={events}
    />
  )
}

function PreviewHome({
  draft,
  storeName,
  products,
  events,
}: {
  draft: PreviewDraft
  storeName: string
  products: Product[]
  events: FloriEvent[]
}) {
  const ta = useTranslations('admin.appearance')
  const headerLabels = useSiteHeaderLabels()
  const footerLabels = useSiteFooterLabels(storeName)
  const th = useTranslations('storefront.home')
  const { theme } = draft
  const sections = mergeHomeSections(draft.sections)
  const isDarkHero = HERO_STYLE_UNDER_HEADER[theme.heroStyle] ?? false
  const gridColumns = layoutValue(theme, 'productGridColumns')
  const featuredCount = gridColumns === '3' ? 3 : 4

  /*
   * Seções que dependem de dados que a prévia não carrega (métricas da loja,
   * arranjo do dia) aparecem como marcador. Inventar números aqui seria
   * mostrar prova social falsa ao próprio lojista — e ele decidiria a ordem
   * das seções com base em algo que não existe.
   */
  const render: Record<HomeSectionKey, () => ReactNode> = {
    hero: () => (
      <Hero
        title={theme.heroTitle}
        subtitle={theme.heroSubtitle}
        image={theme.heroImage}
        style={theme.heroStyle}
        flowerAccent={theme.primaryColor}
        storeName={storeName}
        eyebrow={theme.heroEyebrow || theme.tagline}
        ctaLabel={theme.heroCtaLabel || undefined}
        ctaHref={theme.heroCtaHref || undefined}
        secondaryCta={layoutValue(theme, 'heroSecondaryCta')}
        secondaryCtaLabel={theme.heroSecondaryCtaLabel}
        secondaryCtaHref={theme.heroSecondaryCtaHref}
        align={layoutValue(theme, 'heroAlign')}
        verticalAlign={layoutValue(theme, 'heroVerticalAlign')}
        height={layoutValue(theme, 'heroHeight')}
        titleAccent={layoutValue(theme, 'heroTitleAccent')}
      />
    ),
    dailyPick: () => (
      <Placeholder
        label={ta('preview.dailyPick')}
        note="usa o produto que você destacar"
      />
    ),
    manifesto: () => (
      <Manifesto quote={theme.manifestoText} author={storeName} />
    ),
    collections: () => (
      <Collections
        layout={layoutValue(theme, 'collectionsLayout')}
        images={theme.collectionImages}
      />
    ),
    stats: () => (
      <Placeholder label={ta('preview.stats')} note="usa os seus dados reais" />
    ),
    featured: () =>
      products.length > 0 ? (
        <FeaturedProducts products={products.slice(0, featuredCount)} />
      ) : (
        <Placeholder
          label={ta('preview.featured')}
          note="marque produtos como destaque"
        />
      ),
    process: () => <Process />,
    stories: () => (
      <StoriesCarousel
        labels={storiesLabelsFrom(th, storeName)}
        layout={layoutValue(theme, 'storiesLayout')}
        images={theme.storyImages}
      />
    ),
    events: () =>
      events.length > 0 ? (
        <EventsTeaser events={events} />
      ) : (
        <Placeholder
          label={ta('preview.events')}
          note="cadastre um evento para aparecer"
        />
      ),
    testimonials: () => <Testimonials />,
    cta: () => (
      <HomeCta
        storeName={storeName}
        title={theme.ctaTitle}
        subtitle={theme.ctaSubtitle}
      />
    ),
  }

  return (
    <div
      className="flex min-h-dvh flex-col"
      data-grid-cols={gridColumns}
      data-card-style={layoutValue(theme, 'productCardStyle')}
      data-density={layoutValue(theme, 'contentDensity')}
      data-img-ratio={layoutValue(theme, 'productImageRatio')}
      data-sticky-header={layoutValue(theme, 'stickyHeader')}
      data-card-hover={layoutValue(theme, 'cardHover')}
      data-motion={layoutValue(theme, 'motion')}
      data-skeleton={loadingValue(theme, 'skeletonEnabled')}
    >
      <StoreThemeStyle theme={theme} />
      <SiteHeader
        labels={headerLabels}
        storeName={storeName}
        logoUrl={theme.logoUrl}
        brandDisplay={theme.headerBrand}
        tagline={theme.tagline}
        overDarkHero={isDarkHero}
        logoPosition={layoutValue(theme, 'headerLogoPosition')}
        headerStyle={layoutValue(theme, 'headerStyle')}
        sticky={layoutValue(theme, 'stickyHeader')}
      />
      <main className="flex-1 pt-24">
        {sections
          .filter((s) => s.enabled)
          .map((s) => (
            <Fragment key={s.key}>{render[s.key]()}</Fragment>
          ))}
      </main>
      <SiteFooter
        labels={footerLabels}
        storeName={storeName}
        tagline={theme.tagline}
        instagramUrl={theme.instagramUrl}
        facebookUrl={theme.facebookUrl}
        hours={theme.footerHours}
        address={theme.footerAddress}
        /* Prévia: o rótulo importa, o destino não — e sair da prévia para o
           site da plataforma dentro do iframe seria um beco sem volta. */
        platformUrl="#"
      />
    </div>
  )
}

/** Marcador de seção cujo conteúdo real depende de dados fora da prévia. */
function Placeholder({ label, note }: { label: string; note: string }) {
  const ta = useTranslations('admin.appearance')
  return (
    <section className="bg-background px-6 py-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-1 rounded-lg border border-dashed border-border py-10 text-center">
        <p className="font-heading text-lg text-texto">{label}</p>
        <p className="text-xs text-texto-suave">Na sua loja: {note}.</p>
      </div>
    </section>
  )
}
