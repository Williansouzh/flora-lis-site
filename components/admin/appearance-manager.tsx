'use client'

import { useState } from 'react'
import { Eye, Palette, SlidersHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import {
  THEME_PRESET_DEFINITIONS,
  type AppSettings,
  type ThemePreset,
  type ThemeStyle,
} from '@/types/settings'
import { AccordionSection } from './appearance/accordion-section'
import { ColorField } from './appearance/color-field'
import { CountedField } from './appearance/counted-field'
import { HomeSectionsEditor } from './appearance/home-sections-editor'
import { SaveBar } from './appearance/save-bar'
import { CornerStylePicker, FontPresetPicker } from './appearance/style-pickers'
import {
  CardHoverPicker,
  CardStylePicker,
  CollectionsLayoutPicker,
  ContentDensityPicker,
  HeaderStylePicker,
  ProductImageRatioPicker,
  StickyHeaderPicker,
  StoriesLayoutPicker,
  HeroStylePicker,
  ProductGridDensityPicker,
  paletteOf,
} from './appearance/layout-pickers'
import { PreviewPane } from './appearance/preview-pane'
import { ToastStack, useToasts } from './appearance/toasts'
import { DEFAULT_THEME, useAppearance } from './appearance/use-appearance'
import { ThemesPanel } from './appearance/themes-panel'
import { TemplatesGallery } from './appearance/templates-gallery'

/**
 * Página "Aparência": identidade visual (cores, logo, hero, redes), o layout da
 * vitrine e as seções da home. Estado e salvamento em
 * `appearance/use-appearance`; pickers, campos e avisos em `appearance/`.
 */
export function AppearanceManager({ initial }: { initial: AppSettings }) {
  const {
    theme,
    patchTheme,
    sections,
    moveSection,
    reorderSection,
    toggleSection,
    savedThemes,
    applyStyle,
    applyTemplate,
    saveCurrentTheme,
    deleteTheme,
    saving,
    dirty,
    save,
  } = useAppearance(initial)

  const { toasts, success, error, dismiss } = useToasts()

  /*
   * Abaixo de 1280px não cabem configuração e prévia lado a lado — vira aba.
   * A partir daí as duas colunas convivem e este estado deixa de importar (o
   * CSS mostra ambas), então não há JS medindo largura de tela.
   */
  const [tab, setTab] = useState<'config' | 'preview'>('config')

  // Os wireframes dos pickers são pintados com as cores atuais da loja.
  const palette = paletteOf(theme)

  /*
   * Todo aviso sai daqui, no handler do evento — nunca de um efeito observando
   * `success`/`error`. É o que impede toast repetido a cada re-render e mantém
   * o React Compiler satisfeito.
   */
  async function handleSave() {
    const result = await save()
    if (result.ok) success('Aparência salva. As mudanças já estão no ar na sua loja.')
    else error(result.error ?? 'Não foi possível salvar a aparência.')
  }

  function patchImageList(
    key: 'collectionImages' | 'storyImages',
    index: number,
    value: string,
    length: number,
  ) {
    const current = theme[key] ?? []
    const next = Array.from({ length }, (_, itemIndex) => current[itemIndex] ?? '')
    next[index] = value
    patchTheme({ [key]: next })
  }

  function handleApplyTemplate(id: ThemePreset) {
    applyTemplate(id)
    success(
      `Template “${THEME_PRESET_DEFINITIONS[id].label}” aplicado. Revise e clique em Salvar.`,
    )
  }

  function handleApplyStyle(style: ThemeStyle) {
    applyStyle(style)
    success('Tema aplicado. Revise e clique em Salvar.')
  }

  async function handleSaveTheme(name: string): Promise<boolean> {
    const result = await saveCurrentTheme(name)
    if (result.ok) success(`Tema “${name}” salvo.`)
    else error(result.error ?? 'Não foi possível salvar o tema.')
    return result.ok
  }

  async function handleDeleteTheme(id: string): Promise<boolean> {
    const result = await deleteTheme(id)
    if (result.ok) success('Tema removido.')
    else error(result.error ?? 'Não foi possível remover o tema.')
    return result.ok
  }

  return (
    // `pb-24` no mobile: espaço para a barra de salvar fixa não cobrir o fim.
    <div className="space-y-8 pb-24 md:pb-0">
      <SaveBar dirty={dirty} saving={saving} onSave={handleSave} />

      <header className="flex items-center gap-3">
        <Palette className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">Aparência</h1>
          <p className="text-texto-suave">
            Personalize as cores, o logo e as seções da sua loja.
          </p>
        </div>
      </header>

      {/*
        Alternador só onde falta largura para as duas colunas. São botões de
        alternância (`aria-pressed`), e não o padrão ARIA de abas: a partir de
        1280px este seletor some e os DOIS painéis ficam visíveis — um
        `tabpanel` sem `tab` correspondente seria semântica quebrada, além de
        violação de acessibilidade.
      */}
      <div className="flex gap-1 rounded-lg border border-border p-1 xl:hidden">
        <ViewToggle
          active={tab === 'config'}
          onClick={() => setTab('config')}
          icon={<SlidersHorizontal className="size-4" aria-hidden />}
          label="Configurar"
        />
        <ViewToggle
          active={tab === 'preview'}
          onClick={() => setTab('preview')}
          icon={<Eye className="size-4" aria-hidden />}
          label="Prévia"
        />
      </div>

      <div className="gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(28rem,38%)] xl:items-start">
        <div className={cn('space-y-6', tab !== 'config' && 'hidden xl:block')}>
        {/* ─── Templates prontos (loja inteira vestida de uma vez) ─── */}
        <TemplatesGallery onApply={handleApplyTemplate} />

        {/* ─── Temas prontos + meus temas ─── */}
        <ThemesPanel
          theme={theme}
          savedThemes={savedThemes}
          onApply={handleApplyStyle}
          onSave={handleSaveTheme}
          onDelete={handleDeleteTheme}
        />

        {/* ─── Cores ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Cores da loja</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <ColorField
              id="primary-color"
              label="Cor principal"
              hint="Botões, títulos e links — o tom que define a marca."
              value={theme.primaryColor}
              onChange={(v) => patchTheme({ primaryColor: v })}
              defaultValue={DEFAULT_THEME.primaryColor}
              preview="primary"
              /* Os botões da vitrine levam rótulo branco por cima desta cor. */
              contrastAgainst="#ffffff"
            />
            <ColorField
              id="accent-color"
              label="Cor de destaque"
              hint="Detalhes, filetes e palavras em itálico nos títulos."
              value={theme.accentColor}
              onChange={(v) => patchTheme({ accentColor: v })}
              defaultValue={DEFAULT_THEME.accentColor}
              preview="accent"
            />
            <ColorField
              id="background-color"
              label="Cor de fundo"
              hint="Fundo das páginas. Tons claros mantêm o texto legível."
              value={theme.backgroundColor}
              onChange={(v) => patchTheme({ backgroundColor: v })}
              defaultValue={DEFAULT_THEME.backgroundColor}
              preview="background"
            />
          </div>
        </section>

        {/* ─── Tipografia e estilo ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-6">
          <h2 className="font-heading text-lg text-foreground">Tipografia e estilo</h2>
          <FontPresetPicker
            value={theme.fontPreset}
            onChange={(preset) => patchTheme({ fontPreset: preset })}
          />
          <CornerStylePicker
            value={theme.cornerStyle}
            primaryColor={palette.primary}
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
          <CountedField
            id="tagline"
            label="Frase da loja"
            hint="Aparece no cabeçalho e no rodapé, abaixo do nome."
            value={theme.tagline}
            onChange={(v) => patchTheme({ tagline: v })}
            maxLength={160}
            placeholder="Flores que falam pelo coração."
          />
          <CountedField
            id="announcement"
            label="Barra de anúncio"
            hint="Faixa no topo do site para promoções e avisos. Vazio = oculta."
            value={theme.announcementText}
            onChange={(v) => patchTheme({ announcementText: v })}
            maxLength={160}
            placeholder="🌸 Frete grátis nas entregas acima de R$ 150!"
          />
          <ColorField
            id="announcement-bg"
            label="Cor da barra de anúncio"
            hint="Fundo da faixa. Vazio = cor principal da loja."
            value={theme.announcementBg || DEFAULT_THEME.primaryColor}
            onChange={(v) => patchTheme({ announcementBg: v })}
            defaultValue={DEFAULT_THEME.primaryColor}
            contrastAgainst="#ffffff"
          />
        </section>

        {/* ─── Banner principal ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-5">
          <h2 className="font-heading text-lg text-foreground">Banner principal (hero)</h2>
          <HeroStylePicker
            value={theme.heroStyle}
            palette={palette}
            onChange={(style) => patchTheme({ heroStyle: style })}
          />
          <CountedField
            id="hero-title"
            label="Título"
            value={theme.heroTitle}
            onChange={(v) => patchTheme({ heroTitle: v })}
            maxLength={120}
            placeholder="Flores que traduzem o que as palavras não alcançam"
          />
          <CountedField
            id="hero-subtitle"
            label="Subtítulo"
            value={theme.heroSubtitle}
            onChange={(v) => patchTheme({ heroSubtitle: v })}
            maxLength={240}
            placeholder="Buquês, arranjos e presentes criados à mão…"
          />
          {theme.heroStyle === 'minimal' ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-3 text-xs text-texto-suave">
              O banner <strong>minimal</strong> não usa foto — ele mostra só o
              texto sobre a cor principal. Troque o estilo acima para voltar a
              exibir a imagem.
            </p>
          ) : (
            <ImageUploadField
              label="Imagem do banner"
              hint="Foto vertical (4:5) com boa iluminação."
              value={theme.heroImage}
              onChange={(url) => patchTheme({ heroImage: url })}
            />
          )}
        </section>

        {/* ─── Layout da vitrine ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-6">
          <div>
            <h2 className="font-heading text-lg text-foreground">Layout da vitrine</h2>
            <p className="mt-1 text-xs text-texto-suave">
              Como o cabeçalho, a lista de produtos e as seções da home se
              organizam na sua loja.
            </p>
          </div>
          <ContentDensityPicker
            value={theme.contentDensity}
            palette={palette}
            onChange={(density) => patchTheme({ contentDensity: density })}
          />
          <HeaderStylePicker
            logoPosition={theme.headerLogoPosition}
            headerStyle={theme.headerStyle}
            palette={palette}
            onChangeLogoPosition={(position) =>
              patchTheme({ headerLogoPosition: position })
            }
            onChangeHeaderStyle={(style) => patchTheme({ headerStyle: style })}
          />
          <StickyHeaderPicker
            value={theme.stickyHeader}
            palette={palette}
            onChange={(mode) => patchTheme({ stickyHeader: mode })}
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
          <ProductImageRatioPicker
            value={theme.productImageRatio}
            palette={palette}
            onChange={(ratio) => patchTheme({ productImageRatio: ratio })}
          />
          <CardHoverPicker
            value={theme.cardHover}
            palette={palette}
            onChange={(mode) => patchTheme({ cardHover: mode })}
          />
          <StoriesLayoutPicker
            value={theme.storiesLayout}
            palette={palette}
            onChange={(layout) => patchTheme({ storiesLayout: layout })}
          />
          <CollectionsLayoutPicker
            value={theme.collectionsLayout}
            palette={palette}
            onChange={(layout) => patchTheme({ collectionsLayout: layout })}
          />
        </section>

        <AccordionSection
          title="Imagens de Coleções e Momentos"
          hint="Troque as fotos dos cards exibidos nessas duas seções da página inicial."
        >
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Seção Coleções</h3>
              <p className="mt-1 text-xs text-texto-suave">Prefira imagens verticais, com proporção 3:4.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {['Romance', 'Minimal', 'Eventos'].map((label, index) => (
                <ImageUploadField
                  key={label}
                  label={label}
                  value={theme.collectionImages?.[index] ?? ''}
                  onChange={(url) => patchImageList('collectionImages', index, url, 3)}
                />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Seção Momentos</h3>
              <p className="mt-1 text-xs text-texto-suave">As cinco imagens aparecem no carrossel ou na esteira.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {['Pedido de casamento', 'Nova mamãe', 'Aniversário', 'Homenagem', 'Só porque sim'].map((label, index) => (
                <ImageUploadField
                  key={label}
                  label={label}
                  value={theme.storyImages?.[index] ?? ''}
                  onChange={(url) => patchImageList('storyImages', index, url, 5)}
                />
              ))}
            </div>
          </div>
        </AccordionSection>

        {/* ─── Textos das seções (recolhido: conteúdo que se escreve uma vez) ─── */}
        <AccordionSection
          title="Textos das seções"
          hint="Frases da home. Deixe vazio para usar o texto padrão."
        >
          <CountedField
            id="manifesto-text"
            label="Frase de marca (manifesto)"
            value={theme.manifestoText}
            onChange={(v) => patchTheme({ manifestoText: v })}
            maxLength={280}
            rows={3}
            placeholder="Não vendemos flores. Traduzimos o que não cabe em palavras…"
          />
          <CountedField
            id="cta-title"
            label="Título da chamada final"
            value={theme.ctaTitle}
            onChange={(v) => patchTheme({ ctaTitle: v })}
            maxLength={120}
            placeholder="Faça de hoje um dia inesquecível"
          />
          <CountedField
            id="cta-subtitle"
            label="Subtítulo da chamada final"
            value={theme.ctaSubtitle}
            onChange={(v) => patchTheme({ ctaSubtitle: v })}
            maxLength={200}
            rows={2}
            placeholder="Escolha o arranjo, escreva o cartão e diga o endereço…"
          />
        </AccordionSection>

        {/* ─── Contato e rodapé ─── */}
        <AccordionSection
          title="Contato e rodapé"
          hint="Redes sociais, endereço e horários exibidos no rodapé."
        >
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
          <CountedField
            id="footer-address"
            label="Endereço da loja"
            value={theme.footerAddress}
            onChange={(v) => patchTheme({ footerAddress: v })}
            maxLength={200}
            placeholder="Rua das Flores, 123 — Centro, São Paulo/SP"
          />
          <CountedField
            id="footer-hours"
            label="Horário de funcionamento"
            hint="Uma linha por período (ex.: “Seg a Sex: 8h às 19h”)."
            value={theme.footerHours}
            onChange={(v) => patchTheme({ footerHours: v })}
            maxLength={160}
            rows={2}
            placeholder={'Seg a Sex: 8h às 19h\nSábado: 8h às 14h'}
          />
        </AccordionSection>

        {/* ─── Seções da home ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Seções da página inicial</h2>
          <p className="text-sm text-texto-suave">
            Arraste pela alça para reordenar, ou use as setas. O olho riscado
            esconde a seção da home.
          </p>
          <HomeSectionsEditor
            sections={sections}
            onMove={moveSection}
            onReorder={reorderSection}
            onToggle={toggleSection}
          />
        </section>
        </div>

        {/*
          No desktop a prévia acompanha a rolagem da configuração — é o ponto
          de olhar para o resultado enquanto se mexe num campo lá embaixo.
        */}
        <div
          className={cn(
            'xl:sticky xl:top-20 xl:h-[calc(100dvh-7rem)]',
            tab !== 'preview' && 'hidden xl:block',
            tab === 'preview' && 'h-[70dvh]',
          )}
        >
          <PreviewPane draft={{ theme, sections }} />
        </div>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}

function ViewToggle({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
        active
          ? 'bg-rosa-suave/60 font-medium text-bordo'
          : 'text-texto-suave hover:text-foreground',
      )}
    >
      {icon}
      {label}
    </button>
  )
}
