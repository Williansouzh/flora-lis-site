'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Eye, Palette, SlidersHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  THEME_PRESET_DEFINITIONS,
  type AppSettings,
  type ThemePreset,
  type ThemeStyle,
} from '@/types/settings'
import {
  BRAND_TONE_DEFINITIONS,
  type BrandTone,
  type BrandTonePart,
} from '@/types/brand-tone'
import type { NicheThemeDefinition } from '@/lib/store-themes'
import { SaveBar } from './appearance/save-bar'
import { PreviewPane } from './appearance/preview-pane'
import { ToastStack, useToasts } from './appearance/toasts'
import { useAppearance } from './appearance/use-appearance'
import { ThemesPanel } from './appearance/themes-panel'
import { TemplatesGallery } from './appearance/templates-gallery'
import { NicheThemesGallery } from './appearance/niche-themes-gallery'
import { BrandTonePanel } from './appearance/brand-tone-panel'
import { OrderFieldsPanel } from './appearance/order-fields-panel'
import { MessageTemplatesPanel } from './appearance/message-templates-panel'
import { LoadingPanel } from './appearance/loading-panel'
import { AppearanceIdentitySections } from './appearance/appearance-identity-sections'
import { AppearanceContentSections } from './appearance/appearance-content-sections'

/**
 * Página "Aparência": identidade visual (cores, logo, hero, redes), o layout da
 * vitrine e as seções da home. Estado e salvamento em
 * `appearance/use-appearance`; pickers, campos e avisos em `appearance/`.
 */
export function AppearanceManager({ initial }: { initial: AppSettings }) {
  const tx = useTranslations('admin.appearance')
  const {
    theme,
    brandTone,
    patchTheme,
    sections,
    moveSection,
    reorderSection,
    toggleSection,
    savedThemes,
    applyStyle,
    applyTemplate,
    applyBrandTone,
    applyNicheTheme,
    activateSuggestedFields,
    orderFields,
    toggleOrderField,
    toggleOrderFieldRequired,
    messageTemplates,
    setMessageTemplate,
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

  /*
   * Todo aviso sai daqui, no handler do evento — nunca de um efeito observando
   * `success`/`error`. É o que impede toast repetido a cada re-render e mantém
   * o React Compiler satisfeito.
   */
  async function handleSave() {
    const result = await save()
    if (result.ok) success(tx('savedToast'))
    else error(result.error ?? tx('saveFailed'))
  }

  function handleApplyTemplate(id: ThemePreset) {
    applyTemplate(id)
    success(
      `Template “${THEME_PRESET_DEFINITIONS[id].label}” aplicado. Revise e clique em Salvar.`,
    )
  }

  function handleApplyBrandTone(tone: BrandTone, parts: readonly BrandTonePart[]) {
    applyBrandTone(tone, parts)
    success(
      `Tom “${BRAND_TONE_DEFINITIONS[tone].label}” aplicado. Revise e clique em Salvar.`,
    )
  }

  function handleApplyNicheTheme(niche: NicheThemeDefinition) {
    applyNicheTheme(niche)
    success(`Tema “${niche.label}” aplicado. Revise e clique em Salvar.`)
  }

  function handleApplyStyle(style: ThemeStyle) {
    applyStyle(style)
    success('Tema aplicado. Revise e clique em Salvar.')
  }

  async function handleSaveTheme(name: string): Promise<boolean> {
    const result = await saveCurrentTheme(name)
    if (result.ok) success(`Tema “${name}” salvo.`)
    else error(result.error ?? tx('themeSaveFailed'))
    return result.ok
  }

  async function handleDeleteTheme(id: string): Promise<boolean> {
    const result = await deleteTheme(id)
    if (result.ok) success('Tema removido.')
    else error(result.error ?? tx('themeRemoveFailed'))
    return result.ok
  }

  return (
    // `pb-24` no mobile: espaço para a barra de salvar fixa não cobrir o fim.
    <div className="space-y-8 pb-24 md:pb-0">
      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={handleSave}
        buttonLoaderStyle={theme.buttonLoaderStyle}
      />

      <header className="flex items-center gap-3">
        <Palette className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">{tx('managerTitle')}</h1>
          <p className="text-texto-suave">{tx('managerDescription')}</p>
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
          label={tx('tabConfigure')}
        />
        <ViewToggle
          active={tab === 'preview'}
          onClick={() => setTab('preview')}
          icon={<Eye className="size-4" aria-hidden />}
          label={tx('tabPreview')}
        />
      </div>

      <div className="gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(28rem,38%)] xl:items-start">
        <div className={cn('space-y-6', tab !== 'config' && 'hidden xl:block')}>
        {/* ─── Templates prontos (loja inteira vestida de uma vez) ─── */}
        <TemplatesGallery onApply={handleApplyTemplate} />

        {/* ─── Temas por segmento (estilo + tom + campos do pedido) ─── */}
        <NicheThemesGallery onApply={handleApplyNicheTheme} />

        {/* ─── Tom da marca (preset emocional, em cascata) ─── */}
        <BrandTonePanel
          activeTone={brandTone}
          motion={theme.motion}
          onApply={handleApplyBrandTone}
          onMotionChange={(motion) => patchTheme({ motion })}
          onActivateSuggestedFields={activateSuggestedFields}
        />

        {/* ─── Temas prontos + meus temas ─── */}
        <ThemesPanel
          theme={theme}
          savedThemes={savedThemes}
          onApply={handleApplyStyle}
          onSave={handleSaveTheme}
          onDelete={handleDeleteTheme}
        />

        <AppearanceIdentitySections theme={theme} patchTheme={patchTheme} />
        <AppearanceContentSections
          theme={theme}
          sections={sections}
          patchTheme={patchTheme}
          moveSection={moveSection}
          reorderSection={reorderSection}
          toggleSection={toggleSection}
        />

        {/* ─── Carregamento e transições ─── */}
        <LoadingPanel theme={theme} patchTheme={patchTheme} />

        {/* ─── Operação: o que o pedido pergunta e o que a loja escreve ─── */}
        <OrderFieldsPanel
          fields={orderFields}
          onToggle={toggleOrderField}
          onToggleRequired={toggleOrderFieldRequired}
        />
        <MessageTemplatesPanel
          templates={messageTemplates}
          tone={brandTone}
          onChange={setMessageTemplate}
        />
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
  const tx = useTranslations('admin.appearance')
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
