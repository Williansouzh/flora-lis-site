'use client'

import { LoaderCircle, Palette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import type { AppSettings } from '@/types/settings'
import { ColorField } from './appearance/color-field'
import { HomeSectionsEditor } from './appearance/home-sections-editor'
import { CornerStylePicker, FontPresetPicker } from './appearance/style-pickers'
import {
  CardStylePicker,
  HeaderStylePicker,
  HeroStylePicker,
  ProductGridDensityPicker,
  paletteOf,
} from './appearance/layout-pickers'
import { useAppearance } from './appearance/use-appearance'
import { ThemesPanel } from './appearance/themes-panel'
import { TemplatesGallery } from './appearance/templates-gallery'

/**
 * Página "Aparência": identidade visual (cores, logo, hero, redes) e as seções
 * da home (liga/desliga + reordenação). Estado e salvamento em
 * `appearance/use-appearance`; pickers e editor de seções em `appearance/`.
 */
export function AppearanceManager({ initial }: { initial: AppSettings }) {
  const {
    theme,
    patchTheme,
    sections,
    moveSection,
    toggleSection,
    savedThemes,
    applyStyle,
    applyTemplate,
    saveCurrentTheme,
    deleteTheme,
    saving,
    error,
    success,
    save,
  } = useAppearance(initial)

  // Os wireframes dos pickers são pintados com as cores atuais da loja.
  const palette = paletteOf(theme)

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Palette className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">Aparência</h1>
          <p className="text-texto-suave">
            Personalize as cores, o logo e as seções da sua loja.
          </p>
        </div>
      </header>

      <div className="space-y-6">
        {/* ─── Templates prontos (loja inteira vestida de uma vez) ─── */}
        <TemplatesGallery onApply={applyTemplate} />

        {/* ─── Temas prontos + meus temas ─── */}
        <ThemesPanel
          theme={theme}
          savedThemes={savedThemes}
          onApply={applyStyle}
          onSave={saveCurrentTheme}
          onDelete={deleteTheme}
        />

        {/* ─── Cores ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Cores da loja</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <ColorField
              id="primary-color"
              label="Cor principal"
              hint="Botões, títulos e links."
              value={theme.primaryColor}
              onChange={(v) => patchTheme({ primaryColor: v })}
            />
            <ColorField
              id="accent-color"
              label="Cor de destaque"
              hint="Detalhes e realces."
              value={theme.accentColor}
              onChange={(v) => patchTheme({ accentColor: v })}
            />
            <ColorField
              id="background-color"
              label="Cor de fundo"
              hint="Fundo geral do site."
              value={theme.backgroundColor}
              onChange={(v) => patchTheme({ backgroundColor: v })}
            />
          </div>
        </section>

        {/* ─── Tipografia e estilo ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-5">
          <h2 className="font-heading text-lg text-foreground">Tipografia e estilo</h2>
          <FontPresetPicker
            value={theme.fontPreset}
            onChange={(preset) => patchTheme({ fontPreset: preset })}
          />
          <CornerStylePicker
            value={theme.cornerStyle}
            onChange={(style) => patchTheme({ cornerStyle: style })}
          />
        </section>

        {/* ─── Marca ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Marca</h2>
          <ImageUploadField
            label="Logo"
            hint="Exibido no topo do site no lugar do nome. PNG com fundo transparente fica melhor."
            value={theme.logoUrl}
            onChange={(url) => patchTheme({ logoUrl: url })}
          />
          <ImageUploadField
            label="Favicon (ícone da aba)"
            hint="Imagem quadrada, 64×64 px ou maior."
            value={theme.faviconUrl}
            onChange={(url) => patchTheme({ faviconUrl: url })}
          />
          <div>
            <Label htmlFor="tagline">Frase da loja</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Aparece no rodapé, abaixo do nome.
            </p>
            <Input
              id="tagline"
              value={theme.tagline}
              onChange={(e) => patchTheme({ tagline: e.target.value })}
              placeholder="Flores que falam pelo coração."
              maxLength={160}
            />
          </div>
          <div>
            <Label htmlFor="announcement">Barra de anúncio</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Faixa no topo do site para promoções e avisos. Vazio = oculta.
            </p>
            <Input
              id="announcement"
              value={theme.announcementText}
              onChange={(e) => patchTheme({ announcementText: e.target.value })}
              placeholder="🌸 Frete grátis nas entregas acima de R$ 150!"
              maxLength={160}
            />
          </div>
          <ColorField
            id="announcement-bg"
            label="Cor da barra de anúncio"
            hint="Fundo da faixa. Vazio = cor principal da loja."
            value={theme.announcementBg || '#5c1a2a'}
            onChange={(v) => patchTheme({ announcementBg: v })}
          />
        </section>

        {/* ─── Banner principal ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Banner principal (hero)</h2>
          <HeroStylePicker
            value={theme.heroStyle}
            palette={palette}
            onChange={(style) => patchTheme({ heroStyle: style })}
          />
          <div>
            <Label htmlFor="hero-title">Título</Label>
            <Input
              id="hero-title"
              value={theme.heroTitle}
              onChange={(e) => patchTheme({ heroTitle: e.target.value })}
              placeholder="Flores que traduzem o que as palavras não alcançam"
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="hero-subtitle">Subtítulo</Label>
            <Input
              id="hero-subtitle"
              value={theme.heroSubtitle}
              onChange={(e) => patchTheme({ heroSubtitle: e.target.value })}
              placeholder="Buquês, arranjos e presentes criados à mão…"
              maxLength={240}
            />
          </div>
          <ImageUploadField
            label="Imagem do banner"
            hint="Foto vertical (4:5) com boa iluminação."
            value={theme.heroImage}
            onChange={(url) => patchTheme({ heroImage: url })}
          />
        </section>

        {/* ─── Layout da vitrine ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-6">
          <div>
            <h2 className="font-heading text-lg text-foreground">Layout da vitrine</h2>
            <p className="mt-1 text-xs text-texto-suave">
              Como o cabeçalho e a lista de produtos se organizam na sua loja.
            </p>
          </div>
          <HeaderStylePicker
            logoPosition={theme.headerLogoPosition}
            headerStyle={theme.headerStyle}
            palette={palette}
            onChangeLogoPosition={(position) =>
              patchTheme({ headerLogoPosition: position })
            }
            onChangeHeaderStyle={(style) => patchTheme({ headerStyle: style })}
          />
          <ProductGridDensityPicker
            value={theme.productGridColumns}
            palette={palette}
            onChange={(columns) => patchTheme({ productGridColumns: columns })}
          />
          <CardStylePicker
            value={theme.productCardStyle}
            palette={palette}
            onChange={(style) => patchTheme({ productCardStyle: style })}
          />
        </section>

        {/* ─── Textos das seções ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Textos das seções</h2>
          <p className="text-xs text-texto-suave">
            Personalize as frases das seções da home. Vazio = texto padrão.
          </p>
          <div>
            <Label htmlFor="manifesto-text">Frase de marca (manifesto)</Label>
            <Textarea
              id="manifesto-text"
              value={theme.manifestoText}
              onChange={(e) => patchTheme({ manifestoText: e.target.value })}
              rows={3}
              maxLength={280}
              placeholder="Não vendemos flores. Traduzimos o que não cabe em palavras…"
            />
          </div>
          <div>
            <Label htmlFor="cta-title">Título da chamada final</Label>
            <Input
              id="cta-title"
              value={theme.ctaTitle}
              onChange={(e) => patchTheme({ ctaTitle: e.target.value })}
              placeholder="Faça de hoje um dia inesquecível"
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="cta-subtitle">Subtítulo da chamada final</Label>
            <Textarea
              id="cta-subtitle"
              value={theme.ctaSubtitle}
              onChange={(e) => patchTheme({ ctaSubtitle: e.target.value })}
              rows={2}
              maxLength={200}
              placeholder="Escolha o arranjo, escreva o cartão e diga o endereço…"
            />
          </div>
        </section>

        {/* ─── Contato e rodapé ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Contato e rodapé</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="instagram-url">Instagram</Label>
              <Input
                id="instagram-url"
                value={theme.instagramUrl}
                onChange={(e) => patchTheme({ instagramUrl: e.target.value })}
                placeholder="https://instagram.com/sualoja"
              />
            </div>
            <div>
              <Label htmlFor="facebook-url">Facebook</Label>
              <Input
                id="facebook-url"
                value={theme.facebookUrl}
                onChange={(e) => patchTheme({ facebookUrl: e.target.value })}
                placeholder="https://facebook.com/sualoja"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="footer-address">Endereço da loja</Label>
            <Input
              id="footer-address"
              value={theme.footerAddress}
              onChange={(e) => patchTheme({ footerAddress: e.target.value })}
              placeholder="Rua das Flores, 123 — Centro, São Paulo/SP"
              maxLength={200}
            />
          </div>
          <div>
            <Label htmlFor="footer-hours">Horário de funcionamento</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Uma linha por período (ex.: &ldquo;Seg a Sex: 8h às 19h&rdquo;).
            </p>
            <Textarea
              id="footer-hours"
              rows={2}
              value={theme.footerHours}
              onChange={(e) => patchTheme({ footerHours: e.target.value })}
              placeholder={'Seg a Sex: 8h às 19h\nSábado: 8h às 14h'}
              maxLength={160}
            />
          </div>
        </section>

        {/* ─── Seções da home ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Seções da página inicial</h2>
          <p className="text-sm text-texto-suave">
            Escolha o que aparece na home e em qual ordem.
          </p>
          <HomeSectionsEditor
            sections={sections}
            onMove={moveSection}
            onToggle={toggleSection}
          />
        </section>

        <div className="flex items-center gap-4">
          <Button onClick={save} disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Salvar aparência
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && (
            <p className="text-sm text-green-700">
              Salvo. As mudanças já estão no ar na sua loja.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
