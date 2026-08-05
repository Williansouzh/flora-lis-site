'use client'

import { Hourglass } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleField } from '@/components/ui/toggle-field'
import { Loader, LoaderMark } from '@/components/ui/loader'
import { ButtonLoaderMark } from '@/components/ui/button-loader'
import { Skeleton } from '@/components/ui/skeleton'
import { darken, isHexColor, lighten } from '@/lib/utils/color'
import {
  BUTTON_LOADER_STYLES,
  BUTTON_LOADER_STYLE_LABELS,
  DEFAULT_LOADER_TEXT,
  LOADER_COLOR_SOURCES,
  LOADER_COLOR_SOURCE_LABELS,
  LOADER_SPEEDS,
  LOADER_SPEED_DURATION,
  LOADER_SPEED_HINTS,
  LOADER_SPEED_LABELS,
  LOADER_STYLES,
  LOADER_STYLE_HINTS,
  LOADER_STYLE_LABELS,
  LOADER_TEXT_MAX_LENGTH,
  loaderText,
  loadingValue,
  SKELETON_TINTS,
  SKELETON_TINT_LABELS,
  type LoaderStyle,
} from '@/types/loading'
import type { StoreTheme } from '@/types/settings'
import { ColorField } from './color-field'
import { AccordionSection } from './accordion-section'

type PatchTheme = (patch: Partial<StoreTheme>) => void

/**
 * Seção "Carregamento e transições".
 *
 * Cada opção é mostrada JÁ ANIMADA, com a cor e o ritmo que a loja escolheu —
 * "Botão floral" e "Pulso" não significam nada como texto, e um loader é
 * exatamente o tipo de coisa que só se julga vendo rodar. A prévia usa os
 * mesmos componentes da vitrine, então não há como ela divergir do resultado.
 */
export function LoadingPanel({
  theme,
  patchTheme,
}: {
  theme: StoreTheme
  patchTheme: PatchTheme
}) {
  const speed = loadingValue(theme, 'loaderSpeed')
  const color = resolveLoaderColor(theme)
  const previewStyle = {
    '--loader-color': color,
    '--loader-duration': LOADER_SPEED_DURATION[speed],
  } as React.CSSProperties

  return (
    <AccordionSection
      title="Carregamento e transições"
      hint="O que a loja mostra enquanto a página, a vitrine e os botões esperam."
    >
      <div className="flex items-center gap-2 text-sm text-texto-suave">
        <Hourglass className="size-4 text-bordo" aria-hidden />
        Todas as opções abaixo aparecem aqui já animadas, com a sua cor e o seu
        ritmo.
      </div>

      {/* ─── Loader de página ─── */}
      <ToggleField
        id="page-loader-enabled"
        label="Mostrar loader entre páginas"
        description="Aparece só depois de 150ms — navegação rápida continua sem piscar."
        checked={loadingValue(theme, 'pageLoaderEnabled') === 'on'}
        onCheckedChange={(on) =>
          patchTheme({ pageLoaderEnabled: on ? 'on' : 'off' })
        }
      />

      <div>
        <Label>Desenho do loader</Label>
        <p className="mb-2 mt-1 text-xs text-texto-suave">
          Vale para a espera entre páginas e para os blocos que carregam sozinhos.
        </p>
        <div
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
          role="radiogroup"
          aria-label="Desenho do loader"
          style={previewStyle}
        >
          {LOADER_STYLES.map((style) => (
            <LoaderStyleOption
              key={style}
              style={style}
              selected={loadingValue(theme, 'loaderStyle') === style}
              onSelect={() => patchTheme({ loaderStyle: style })}
            />
          ))}
        </div>
      </div>

      {/* ─── Cor ─── */}
      <div>
        <Label>Cor do loader</Label>
        <div
          className="mt-2 grid gap-2 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Cor do loader"
        >
          {LOADER_COLOR_SOURCES.map((source) => (
            <OptionButton
              key={source}
              selected={loadingValue(theme, 'loaderColor') === source}
              onSelect={() => patchTheme({ loaderColor: source })}
              label={LOADER_COLOR_SOURCE_LABELS[source]}
              swatch={
                source === 'primary'
                  ? theme.primaryColor
                  : source === 'accent'
                    ? theme.accentColor
                    : theme.loaderColorCustom || '#000000'
              }
            />
          ))}
        </div>
        {loadingValue(theme, 'loaderColor') === 'custom' && (
          <div className="mt-4">
            <ColorField
              id="loader-color-custom"
              label="Cor personalizada do loader"
              hint="Precisa ter contraste com o fundo da loja para ser vista."
              value={theme.loaderColorCustom || theme.primaryColor}
              onChange={(loaderColorCustom) => patchTheme({ loaderColorCustom })}
              contrastAgainst={theme.backgroundColor}
            />
          </div>
        )}
      </div>

      {/* ─── Velocidade ─── */}
      <div>
        <Label>Velocidade da animação</Label>
        <div
          className="mt-2 grid gap-2 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Velocidade da animação"
        >
          {LOADER_SPEEDS.map((option) => (
            <OptionButton
              key={option}
              selected={speed === option}
              onSelect={() => patchTheme({ loaderSpeed: option })}
              label={LOADER_SPEED_LABELS[option]}
              hint={LOADER_SPEED_HINTS[option]}
            />
          ))}
        </div>
      </div>

      {/* ─── Texto ─── */}
      <div className="space-y-3">
        <ToggleField
          id="loader-text-enabled"
          label="Mostrar frase no loader"
          description="Há lojista que prefere a espera em silêncio."
          checked={loadingValue(theme, 'loaderTextEnabled') === 'on'}
          onCheckedChange={(on) =>
            patchTheme({ loaderTextEnabled: on ? 'on' : 'off' })
          }
        />
        {loadingValue(theme, 'loaderTextEnabled') === 'on' && (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="loader-text">Frase do loader</Label>
              <span className="text-xs text-texto-suave">
                {(theme.loaderText ?? '').length}/{LOADER_TEXT_MAX_LENGTH}
              </span>
            </div>
            <Input
              id="loader-text"
              value={theme.loaderText ?? ''}
              maxLength={LOADER_TEXT_MAX_LENGTH}
              placeholder={DEFAULT_LOADER_TEXT}
              onChange={(event) => patchTheme({ loaderText: event.target.value })}
              className="mt-1.5"
            />
            <p className="mt-1 text-xs text-texto-suave">
              Vazio usa &ldquo;{DEFAULT_LOADER_TEXT}&rdquo;. Quem usa leitor de
              tela ouve sempre &ldquo;Carregando&rdquo;, seja qual for a frase.
            </p>
          </div>
        )}
      </div>

      {/* ─── Prévia grande ─── */}
      <div
        className="rounded-lg border border-border bg-creme/40 px-4 py-8"
        style={previewStyle}
      >
        <Loader
          style={loadingValue(theme, 'loaderStyle')}
          label={loaderText(theme)}
          ariaLabel="Prévia do loader"
        />
      </div>

      {/* ─── Skeleton ─── */}
      <div className="space-y-3 border-t border-border pt-5">
        <ToggleField
          id="skeleton-enabled"
          label="Usar esqueleto na vitrine"
          description="Blocos no formato dos cards, em vez de um loader no meio da tela."
          checked={loadingValue(theme, 'skeletonEnabled') === 'on'}
          onCheckedChange={(on) =>
            patchTheme({ skeletonEnabled: on ? 'on' : 'off' })
          }
        />
        {loadingValue(theme, 'skeletonEnabled') === 'on' && (
          <>
            <div
              className="grid gap-2 sm:grid-cols-3"
              role="radiogroup"
              aria-label="Cor do esqueleto"
            >
              {SKELETON_TINTS.map((tint) => (
                <OptionButton
                  key={tint}
                  selected={loadingValue(theme, 'skeletonTint') === tint}
                  onSelect={() => patchTheme({ skeletonTint: tint })}
                  label={SKELETON_TINT_LABELS[tint]}
                  swatch={skeletonBase({ ...theme, skeletonTint: tint })}
                />
              ))}
            </div>
            {loadingValue(theme, 'skeletonTint') === 'custom' && (
              <ColorField
                id="skeleton-color-custom"
                label="Cor personalizada do esqueleto"
                hint="Um tom próximo do fundo — o esqueleto não deve chamar atenção."
                value={theme.skeletonColorCustom || theme.backgroundColor}
                onChange={(skeletonColorCustom) =>
                  patchTheme({ skeletonColorCustom })
                }
              />
            )}
            <div
              className="flex gap-3 rounded-lg border border-border bg-creme/40 p-4"
              style={
                {
                  ...previewStyle,
                  '--skeleton-base': skeletonBase(theme),
                } as React.CSSProperties
              }
            >
              <Skeleton className="aspect-[4/5] w-20 shrink-0" />
              <div className="flex flex-1 flex-col justify-center gap-2">
                <Skeleton height="0.75rem" width="30%" />
                <Skeleton height="1rem" width="70%" />
                <Skeleton height="0.875rem" width="40%" />
              </div>
            </div>
          </>
        )}
      </div>

      {/* ─── Botões ─── */}
      <div className="space-y-3 border-t border-border pt-5">
        <Label>Loader nos botões</Label>
        <p className="text-xs text-texto-suave">
          Aparece ao enviar um formulário ou finalizar a compra. O botão nunca
          muda de largura — o rótulo some no lugar, e o loader entra por cima.
        </p>
        <div
          className="grid gap-2 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Loader nos botões"
          style={previewStyle}
        >
          {BUTTON_LOADER_STYLES.map((option) => {
            const selected = loadingValue(theme, 'buttonLoaderStyle') === option
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => patchTheme({ buttonLoaderStyle: option })}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors',
                  selected
                    ? 'border-vinho bg-rosa-suave/40'
                    : 'border-border hover:border-vinho/50',
                )}
              >
                <span className="text-sm text-foreground">
                  {BUTTON_LOADER_STYLE_LABELS[option]}
                </span>
                <span
                  aria-hidden
                  className="flex h-8 min-w-24 items-center justify-center rounded-md px-3 text-xs text-white"
                  style={{ background: theme.primaryColor }}
                >
                  {option === 'text' ? (
                    'Salvando…'
                  ) : option === 'none' ? (
                    <span className="opacity-50">Salvar</span>
                  ) : (
                    <ButtonLoaderMark style={option} />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </AccordionSection>
  )
}

/** Card de um desenho de loader, com a animação real rodando dentro. */
function LoaderStyleOption({
  style,
  selected,
  onSelect,
}: {
  style: LoaderStyle
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex flex-col items-center gap-2 rounded-lg border p-4 text-center transition-colors',
        selected ? 'border-vinho bg-rosa-suave/40' : 'border-border hover:border-vinho/50',
      )}
    >
      <span
        className="flora-loader flex h-12 items-center justify-center"
        style={{ '--loader-size': '2rem' } as React.CSSProperties}
      >
        <LoaderMark style={style} />
      </span>
      <span className="text-sm font-medium text-foreground">
        {LOADER_STYLE_LABELS[style]}
      </span>
      <span className="text-xs leading-snug text-texto-suave">
        {LOADER_STYLE_HINTS[style]}
      </span>
    </button>
  )
}

function OptionButton({
  selected,
  onSelect,
  label,
  hint,
  swatch,
}: {
  selected: boolean
  onSelect: () => void
  label: string
  hint?: string
  swatch?: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex items-start gap-2 rounded-lg border p-3 text-left transition-colors',
        selected ? 'border-vinho bg-rosa-suave/40' : 'border-border hover:border-vinho/50',
      )}
    >
      {swatch && (
        <span
          aria-hidden
          className="mt-0.5 size-4 shrink-0 rounded-full border border-border"
          style={{ background: swatch }}
        />
      )}
      <span>
        <span className="block text-sm text-foreground">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-texto-suave">{hint}</span>}
      </span>
    </button>
  )
}

/**
 * Cor do loader efetiva. Duplica a lógica de `StoreThemeStyle` porque aqui ela
 * roda no navegador, sobre o rascunho ainda não salvo — o painel precisa
 * mostrar a cor que a loja ACABOU de escolher, não a que está no servidor.
 */
function resolveLoaderColor(theme: StoreTheme): string {
  const source = loadingValue(theme, 'loaderColor')
  if (source === 'custom' && isHexColor(theme.loaderColorCustom)) {
    return theme.loaderColorCustom
  }
  if (source === 'accent' && isHexColor(theme.accentColor)) return theme.accentColor
  return isHexColor(theme.primaryColor) ? theme.primaryColor : '#5c1a2a'
}

/** Base do esqueleto — mesma derivação de `StoreThemeStyle`, para a prévia. */
function skeletonBase(theme: StoreTheme): string {
  const tint = loadingValue(theme, 'skeletonTint')
  if (tint === 'custom' && isHexColor(theme.skeletonColorCustom)) {
    return theme.skeletonColorCustom
  }
  if (tint === 'primary' && isHexColor(theme.primaryColor)) {
    return lighten(theme.primaryColor, 0.86)
  }
  return darken(isHexColor(theme.backgroundColor) ? theme.backgroundColor : '#f3ede4', 0.06)
}
