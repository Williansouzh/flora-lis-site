import { ImageUploadField } from '@/components/admin/image-upload-field'
import { useTranslations } from 'next-intl'
import { ToggleField } from '@/components/ui/toggle-field'
import type { StoreTheme } from '@/types/settings'
import { ColorField } from './color-field'
import { CountedField } from './counted-field'
import { CornerStylePicker, FontPresetPicker } from './style-pickers'
import {
  CardHoverPicker,
  CardStylePicker,
  CollectionsLayoutPicker,
  ContentDensityPicker,
  HeaderStylePicker,
  HeroStylePicker,
  ProductGridDensityPicker,
  ProductImageRatioPicker,
  StickyHeaderPicker,
  StoriesLayoutPicker,
  paletteOf,
} from './layout-pickers'
import {
  HeroAlignPicker,
  HeroFontPicker,
  HeroHeightPicker,
  HeroOverlayPicker,
  HeroTitleAccentPicker,
  HeroVerticalAlignPicker,
} from './hero-pickers'
import { DEFAULT_THEME } from './use-appearance'
import { HERO_CTA_DEFAULTS } from '@/types/settings'

type PatchTheme = (patch: Partial<StoreTheme>) => void

export function AppearanceIdentitySections({
  theme,
  patchTheme,
}: {
  theme: StoreTheme
  patchTheme: PatchTheme
}) {
  const ta = useTranslations('admin.appearance')
  /*
   * O placeholder mostra o texto que a VITRINE usaria — então vem do catálogo
   * da vitrine, não do painel. Se saísse de `admin.appearance`, a lojista veria
   * uma frase e a loja publicaria outra.
   */
  const th = useTranslations('storefront.home.hero')
  const palette = paletteOf(theme)
  return (
    <>
      <section className="space-y-4 rounded-xl border border-border bg-background p-6">
        <h2 className="font-heading text-lg text-foreground">
          {ta('colors.section')}
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          <ColorField
            id="primary-color"
            label={ta('colors.primary')}
            hint={ta('colors.primaryHelper')}
            value={theme.primaryColor}
            onChange={(primaryColor) => patchTheme({ primaryColor })}
            defaultValue={DEFAULT_THEME.primaryColor}
            preview="primary"
            contrastAgainst="#ffffff"
          />
          <ColorField
            id="accent-color"
            label={ta('colors.accent')}
            hint={ta('colors.accentHelper')}
            value={theme.accentColor}
            onChange={(accentColor) => patchTheme({ accentColor })}
            defaultValue={DEFAULT_THEME.accentColor}
            preview="accent"
          />
          <ColorField
            id="background-color"
            label={ta('colors.background')}
            hint={ta('colors.backgroundHelper')}
            value={theme.backgroundColor}
            onChange={(backgroundColor) => patchTheme({ backgroundColor })}
            defaultValue={DEFAULT_THEME.backgroundColor}
            preview="background"
          />
        </div>
      </section>
      <section className="space-y-6 rounded-xl border border-border bg-background p-6">
        <h2 className="font-heading text-lg text-foreground">
          {ta('brand.typography')}
        </h2>
        <FontPresetPicker
          value={theme.fontPreset}
          onChange={(fontPreset) => patchTheme({ fontPreset })}
        />
        <CornerStylePicker
          value={theme.cornerStyle}
          primaryColor={palette.primary}
          onChange={(cornerStyle) => patchTheme({ cornerStyle })}
        />
      </section>
      <section className="space-y-4 rounded-xl border border-border bg-background p-6">
        <h2 className="font-heading text-lg text-foreground">
          {ta('brand.section')}
        </h2>
        <ImageUploadField
          label={ta('brand.logo')}
          hint={ta('brand.logoHelper')}
          value={theme.logoUrl}
          onChange={(logoUrl) => patchTheme({ logoUrl })}
        />
        <ImageUploadField
          label={ta('brand.favicon')}
          hint={ta('brand.faviconHelper')}
          value={theme.faviconUrl}
          onChange={(faviconUrl) => patchTheme({ faviconUrl })}
        />
        <CountedField
          id="tagline"
          label={ta('brand.tagline')}
          hint={ta('brand.taglineHelper')}
          value={theme.tagline}
          onChange={(tagline) => patchTheme({ tagline })}
          maxLength={160}
          placeholder={ta('brand.taglinePlaceholder')}
        />
        <CountedField
          id="announcement"
          label={ta('brand.announcement')}
          hint={ta('brand.announcementHelper')}
          value={theme.announcementText}
          onChange={(announcementText) => patchTheme({ announcementText })}
          maxLength={160}
          placeholder={ta('brand.announcementPlaceholder')}
        />
        <ColorField
          id="announcement-bg"
          label={ta('brand.announcementColor')}
          hint={ta('brand.announcementColorHelper')}
          value={theme.announcementBg || DEFAULT_THEME.primaryColor}
          onChange={(announcementBg) => patchTheme({ announcementBg })}
          defaultValue={DEFAULT_THEME.primaryColor}
          contrastAgainst="#ffffff"
        />
      </section>
      <section className="space-y-5 rounded-xl border border-border bg-background p-6">
        <h2 className="font-heading text-lg text-foreground">
          {ta('hero.section')}
        </h2>
        <HeroStylePicker
          value={theme.heroStyle}
          palette={palette}
          onChange={(heroStyle) => patchTheme({ heroStyle })}
        />
        <CountedField
          id="hero-eyebrow"
          label={ta('hero.eyebrow')}
          hint={ta('hero.eyebrowHelper')}
          value={theme.heroEyebrow}
          onChange={(heroEyebrow) => patchTheme({ heroEyebrow })}
          maxLength={80}
          placeholder={ta('hero.eyebrowPlaceholder')}
        />
        <CountedField
          id="hero-title"
          label={ta('hero.title')}
          value={theme.heroTitle}
          onChange={(heroTitle) => patchTheme({ heroTitle })}
          maxLength={120}
          placeholder={ta('hero.titlePlaceholder')}
        />
        <CountedField
          id="hero-subtitle"
          label={ta('hero.subtitle')}
          value={theme.heroSubtitle}
          onChange={(heroSubtitle) => patchTheme({ heroSubtitle })}
          maxLength={240}
          placeholder={ta('hero.subtitlePlaceholder')}
        />
        {theme.heroStyle === 'minimal' ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-3 text-xs text-texto-suave">
            {ta.rich('hero.minimalNote', {
              b: (chunks) => <strong>{chunks}</strong>,
            })}
            Troque o estilo acima para voltar a exibir a imagem.
          </p>
        ) : (
          <ImageUploadField
            label={ta('hero.image')}
            hint={ta('hero.imageHelper')}
            value={theme.heroImage}
            onChange={(heroImage) => patchTheme({ heroImage })}
          />
        )}
        <HeroAlignPicker
          value={theme.heroAlign}
          palette={palette}
          onChange={(heroAlign) => patchTheme({ heroAlign })}
        />
        <HeroVerticalAlignPicker
          value={theme.heroVerticalAlign}
          palette={palette}
          onChange={(heroVerticalAlign) => patchTheme({ heroVerticalAlign })}
        />
        <HeroHeightPicker
          value={theme.heroHeight}
          palette={palette}
          onChange={(heroHeight) => patchTheme({ heroHeight })}
        />
        {theme.heroStyle !== 'minimal' && (
          <HeroOverlayPicker
            value={theme.heroOverlay}
            palette={palette}
            onChange={(heroOverlay) => patchTheme({ heroOverlay })}
          />
        )}
        <HeroFontPicker
          value={theme.heroFontPreset}
          siteFont={theme.fontPreset}
          onChange={(heroFontPreset) => patchTheme({ heroFontPreset })}
        />
        <HeroTitleAccentPicker
          value={theme.heroTitleAccent}
          palette={palette}
          onChange={(heroTitleAccent) => patchTheme({ heroTitleAccent })}
        />
      </section>
      <section className="space-y-5 rounded-xl border border-border bg-background p-6">
        <div>
          <h2 className="font-heading text-lg text-foreground">
            {ta('hero.buttons')}
          </h2>
          <p className="mt-1 text-xs text-texto-suave">
            Campos vazios usam o texto padrão. Uma campanha ativa sobrepõe o
            botão principal enquanto durar.
          </p>
        </div>
        <CountedField
          id="hero-cta-label"
          label={ta('hero.primaryCta')}
          value={theme.heroCtaLabel}
          onChange={(heroCtaLabel) => patchTheme({ heroCtaLabel })}
          maxLength={40}
          placeholder={th('cta')}
        />
        <CountedField
          id="hero-cta-href"
          label={ta('hero.primaryCtaHref')}
          value={theme.heroCtaHref}
          onChange={(heroCtaHref) => patchTheme({ heroCtaHref })}
          maxLength={200}
          placeholder={HERO_CTA_DEFAULTS.ctaHref}
        />
        <ToggleField
          id="hero-secondary-cta"
          label={ta('hero.showSecondary')}
          description={ta('hero.showSecondaryHelper')}
          checked={theme.heroSecondaryCta === 'on'}
          onCheckedChange={(checked) =>
            patchTheme({
              heroSecondaryCta: checked ? 'on' : 'off',
            })
          }
        />
        {theme.heroSecondaryCta === 'on' && (
          <>
            <CountedField
              id="hero-cta2-label"
              label={ta('hero.secondaryCta')}
              value={theme.heroSecondaryCtaLabel}
              onChange={(heroSecondaryCtaLabel) =>
                patchTheme({ heroSecondaryCtaLabel })
              }
              maxLength={40}
              placeholder={th('secondaryCta')}
            />
            <CountedField
              id="hero-cta2-href"
              label={ta('hero.secondaryCtaHref')}
              value={theme.heroSecondaryCtaHref}
              onChange={(heroSecondaryCtaHref) =>
                patchTheme({ heroSecondaryCtaHref })
              }
              maxLength={200}
              placeholder={HERO_CTA_DEFAULTS.secondaryHref}
            />
          </>
        )}
      </section>
      <section className="space-y-6 rounded-xl border border-border bg-background p-6">
        <div>
          <h2 className="font-heading text-lg text-foreground">
            {ta('layout.section')}
          </h2>
          <p className="mt-1 text-xs text-texto-suave">
            {ta('layout.description')}
          </p>
        </div>
        <ContentDensityPicker
          value={theme.contentDensity}
          palette={palette}
          onChange={(contentDensity) => patchTheme({ contentDensity })}
        />
        <HeaderStylePicker
          logoPosition={theme.headerLogoPosition}
          headerStyle={theme.headerStyle}
          brandDisplay={theme.headerBrand ?? 'auto'}
          palette={palette}
          onChangeLogoPosition={(headerLogoPosition) =>
            patchTheme({ headerLogoPosition })
          }
          onChangeHeaderStyle={(headerStyle) => patchTheme({ headerStyle })}
          onChangeBrandDisplay={(headerBrand) => patchTheme({ headerBrand })}
        />
        <StickyHeaderPicker
          value={theme.stickyHeader}
          palette={palette}
          onChange={(stickyHeader) => patchTheme({ stickyHeader })}
        />
        <ProductGridDensityPicker
          value={theme.productGridColumns}
          palette={palette}
          onChange={(productGridColumns) => patchTheme({ productGridColumns })}
        />
        <CardStylePicker
          value={theme.productCardStyle}
          palette={palette}
          onChange={(productCardStyle) => patchTheme({ productCardStyle })}
        />
        <ProductImageRatioPicker
          value={theme.productImageRatio}
          palette={palette}
          onChange={(productImageRatio) => patchTheme({ productImageRatio })}
        />
        <CardHoverPicker
          value={theme.cardHover}
          palette={palette}
          onChange={(cardHover) => patchTheme({ cardHover })}
        />
        <StoriesLayoutPicker
          value={theme.storiesLayout}
          palette={palette}
          onChange={(storiesLayout) => patchTheme({ storiesLayout })}
        />
        <CollectionsLayoutPicker
          value={theme.collectionsLayout}
          palette={palette}
          onChange={(collectionsLayout) => patchTheme({ collectionsLayout })}
        />
      </section>
    </>
  )
}
