import { ImageUploadField } from '@/components/admin/image-upload-field'
import { ToggleField } from '@/components/ui/toggle-field'
import type { StoreTheme } from '@/types/settings'
import { ColorField } from './color-field'
import { CountedField } from './counted-field'
import { CornerStylePicker, FontPresetPicker } from './style-pickers'
import {
  CardHoverPicker, CardStylePicker, CollectionsLayoutPicker, ContentDensityPicker,
  HeaderStylePicker, HeroStylePicker, ProductGridDensityPicker, ProductImageRatioPicker,
  StickyHeaderPicker, StoriesLayoutPicker, paletteOf,
} from './layout-pickers'
import {
  HeroAlignPicker, HeroFontPicker, HeroHeightPicker, HeroOverlayPicker,
  HeroTitleAccentPicker, HeroVerticalAlignPicker,
} from './hero-pickers'
import { DEFAULT_THEME } from './use-appearance'
import { HERO_CTA_DEFAULTS } from '@/types/settings'

type PatchTheme = (patch: Partial<StoreTheme>) => void

export function AppearanceIdentitySections({ theme, patchTheme }: {
  theme: StoreTheme; patchTheme: PatchTheme
}) {
  const palette = paletteOf(theme)
  return <>
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <h2 className="font-heading text-lg text-foreground">Cores da loja</h2>
      <div className="grid gap-6 md:grid-cols-3">
        <ColorField id="primary-color" label="Cor principal" hint="Botões, títulos e links — o tom que define a marca."
          value={theme.primaryColor} onChange={(primaryColor) => patchTheme({ primaryColor })}
          defaultValue={DEFAULT_THEME.primaryColor} preview="primary" contrastAgainst="#ffffff" />
        <ColorField id="accent-color" label="Cor de destaque" hint="Detalhes, filetes e palavras em itálico nos títulos."
          value={theme.accentColor} onChange={(accentColor) => patchTheme({ accentColor })}
          defaultValue={DEFAULT_THEME.accentColor} preview="accent" />
        <ColorField id="background-color" label="Cor de fundo" hint="Fundo das páginas. Tons claros mantêm o texto legível."
          value={theme.backgroundColor} onChange={(backgroundColor) => patchTheme({ backgroundColor })}
          defaultValue={DEFAULT_THEME.backgroundColor} preview="background" />
      </div>
    </section>
    <section className="space-y-6 rounded-xl border border-border bg-background p-6">
      <h2 className="font-heading text-lg text-foreground">Tipografia e estilo</h2>
      <FontPresetPicker value={theme.fontPreset} onChange={(fontPreset) => patchTheme({ fontPreset })} />
      <CornerStylePicker value={theme.cornerStyle} primaryColor={palette.primary}
        onChange={(cornerStyle) => patchTheme({ cornerStyle })} />
    </section>
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <h2 className="font-heading text-lg text-foreground">Marca</h2>
      <ImageUploadField label="Logo" hint="Exibido no topo do site no lugar do nome. PNG com fundo transparente fica melhor."
        value={theme.logoUrl} onChange={(logoUrl) => patchTheme({ logoUrl })} />
      <ImageUploadField label="Favicon (ícone da aba)" hint="Imagem quadrada, 64×64 px ou maior."
        value={theme.faviconUrl} onChange={(faviconUrl) => patchTheme({ faviconUrl })} />
      <CountedField id="tagline" label="Frase da loja" hint="Aparece no cabeçalho e no rodapé, abaixo do nome."
        value={theme.tagline} onChange={(tagline) => patchTheme({ tagline })} maxLength={160}
        placeholder="Flores que falam pelo coração." />
      <CountedField id="announcement" label="Barra de anúncio" hint="Faixa no topo do site para promoções e avisos. Vazio = oculta."
        value={theme.announcementText} onChange={(announcementText) => patchTheme({ announcementText })}
        maxLength={160} placeholder="🌸 Frete grátis nas entregas acima de R$ 150!" />
      <ColorField id="announcement-bg" label="Cor da barra de anúncio" hint="Fundo da faixa. Vazio = cor principal da loja."
        value={theme.announcementBg || DEFAULT_THEME.primaryColor}
        onChange={(announcementBg) => patchTheme({ announcementBg })}
        defaultValue={DEFAULT_THEME.primaryColor} contrastAgainst="#ffffff" />
    </section>
    <section className="space-y-5 rounded-xl border border-border bg-background p-6">
      <h2 className="font-heading text-lg text-foreground">Banner principal (hero)</h2>
      <HeroStylePicker value={theme.heroStyle} palette={palette} onChange={(heroStyle) => patchTheme({ heroStyle })} />
      <CountedField id="hero-eyebrow" label="Linha de abertura"
        hint="A frase curta acima do título. Vazio = usa a frase da loja."
        value={theme.heroEyebrow} onChange={(heroEyebrow) => patchTheme({ heroEyebrow })}
        maxLength={80} placeholder="Floricultura artesanal · Desde 2019" />
      <CountedField id="hero-title" label="Título" value={theme.heroTitle}
        onChange={(heroTitle) => patchTheme({ heroTitle })} maxLength={120}
        placeholder="Flores que traduzem o que as palavras não alcançam" />
      <CountedField id="hero-subtitle" label="Subtítulo" value={theme.heroSubtitle}
        onChange={(heroSubtitle) => patchTheme({ heroSubtitle })} maxLength={240}
        placeholder="Buquês, arranjos e presentes criados à mão…" />
      {theme.heroStyle === 'minimal' ? <p className="rounded-lg border border-dashed border-border px-4 py-3 text-xs text-texto-suave">
        O banner <strong>minimal</strong> não usa foto — ele mostra só o texto sobre a cor principal.
        Troque o estilo acima para voltar a exibir a imagem.</p> :
        <ImageUploadField label="Imagem do banner" hint="Foto vertical (4:5) com boa iluminação."
          value={theme.heroImage} onChange={(heroImage) => patchTheme({ heroImage })} />}
      <HeroAlignPicker value={theme.heroAlign} palette={palette}
        onChange={(heroAlign) => patchTheme({ heroAlign })} />
      <HeroVerticalAlignPicker value={theme.heroVerticalAlign} palette={palette}
        onChange={(heroVerticalAlign) => patchTheme({ heroVerticalAlign })} />
      <HeroHeightPicker value={theme.heroHeight} palette={palette}
        onChange={(heroHeight) => patchTheme({ heroHeight })} />
      {theme.heroStyle !== 'minimal' &&
        <HeroOverlayPicker value={theme.heroOverlay} palette={palette}
          onChange={(heroOverlay) => patchTheme({ heroOverlay })} />}
      <HeroFontPicker value={theme.heroFontPreset} siteFont={theme.fontPreset}
        onChange={(heroFontPreset) => patchTheme({ heroFontPreset })} />
      <HeroTitleAccentPicker value={theme.heroTitleAccent} palette={palette}
        onChange={(heroTitleAccent) => patchTheme({ heroTitleAccent })} />
    </section>
    <section className="space-y-5 rounded-xl border border-border bg-background p-6">
      <div><h2 className="font-heading text-lg text-foreground">Botões do banner</h2>
        <p className="mt-1 text-xs text-texto-suave">
          Campos vazios usam o texto padrão. Uma campanha ativa sobrepõe o botão principal enquanto durar.
        </p></div>
      <CountedField id="hero-cta-label" label="Botão principal" value={theme.heroCtaLabel}
        onChange={(heroCtaLabel) => patchTheme({ heroCtaLabel })} maxLength={40}
        placeholder={HERO_CTA_DEFAULTS.ctaLabel} />
      <CountedField id="hero-cta-href" label="Link do botão principal" value={theme.heroCtaHref}
        onChange={(heroCtaHref) => patchTheme({ heroCtaHref })} maxLength={200}
        placeholder={HERO_CTA_DEFAULTS.ctaHref} />
      <ToggleField id="hero-secondary-cta" label="Exibir o segundo botão"
        description="Loja que não faz eventos pode simplesmente desligar."
        checked={theme.heroSecondaryCta === 'on'}
        onCheckedChange={(checked) => patchTheme({
          heroSecondaryCta: checked ? 'on' : 'off',
        })} />
      {theme.heroSecondaryCta === 'on' && <>
        <CountedField id="hero-cta2-label" label="Segundo botão" value={theme.heroSecondaryCtaLabel}
          onChange={(heroSecondaryCtaLabel) => patchTheme({ heroSecondaryCtaLabel })} maxLength={40}
          placeholder={HERO_CTA_DEFAULTS.secondaryLabel} />
        <CountedField id="hero-cta2-href" label="Link do segundo botão" value={theme.heroSecondaryCtaHref}
          onChange={(heroSecondaryCtaHref) => patchTheme({ heroSecondaryCtaHref })} maxLength={200}
          placeholder={HERO_CTA_DEFAULTS.secondaryHref} />
      </>}
    </section>
    <section className="space-y-6 rounded-xl border border-border bg-background p-6">
      <div><h2 className="font-heading text-lg text-foreground">Layout da vitrine</h2>
        <p className="mt-1 text-xs text-texto-suave">Como o cabeçalho, a lista de produtos e as seções da home se organizam na sua loja.</p></div>
      <ContentDensityPicker value={theme.contentDensity} palette={palette} onChange={(contentDensity) => patchTheme({ contentDensity })} />
      <HeaderStylePicker logoPosition={theme.headerLogoPosition} headerStyle={theme.headerStyle} palette={palette}
        onChangeLogoPosition={(headerLogoPosition) => patchTheme({ headerLogoPosition })}
        onChangeHeaderStyle={(headerStyle) => patchTheme({ headerStyle })} />
      <StickyHeaderPicker value={theme.stickyHeader} palette={palette} onChange={(stickyHeader) => patchTheme({ stickyHeader })} />
      <ProductGridDensityPicker value={theme.productGridColumns} palette={palette} onChange={(productGridColumns) => patchTheme({ productGridColumns })} />
      <CardStylePicker value={theme.productCardStyle} palette={palette} onChange={(productCardStyle) => patchTheme({ productCardStyle })} />
      <ProductImageRatioPicker value={theme.productImageRatio} palette={palette} onChange={(productImageRatio) => patchTheme({ productImageRatio })} />
      <CardHoverPicker value={theme.cardHover} palette={palette} onChange={(cardHover) => patchTheme({ cardHover })} />
      <StoriesLayoutPicker value={theme.storiesLayout} palette={palette} onChange={(storiesLayout) => patchTheme({ storiesLayout })} />
      <CollectionsLayoutPicker value={theme.collectionsLayout} palette={palette} onChange={(collectionsLayout) => patchTheme({ collectionsLayout })} />
    </section>
  </>
}
