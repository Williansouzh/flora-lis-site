import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { contrastRatio } from '@/lib/utils/color'

/** O que a prévia desenha — cada cor afeta partes diferentes da vitrine. */
export type ColorPreviewKind = 'primary' | 'accent' | 'background'

interface ColorFieldProps {
  id: string
  label: string
  hint: string
  value: string
  onChange: (value: string) => void
  /** Valor de fábrica: habilita o "restaurar padrão". */
  defaultValue?: string
  /** Desenho da prévia. Sem isto, só o par seletor + hex. */
  preview?: ColorPreviewKind
  /**
   * Verifica o contraste contra esta cor e avisa abaixo de 4.5:1. Use onde a
   * cor recebe TEXTO por cima (a principal preenche botões com rótulo claro).
   */
  contrastAgainst?: string
}

const HEX = /^#[0-9a-fA-F]{6}$/
/** Mínimo da WCAG AA para texto normal. */
const MIN_CONTRAST = 4.5

/**
 * Par seletor-de-cor + campo hex, com prévia do que a cor afeta na vitrine,
 * atalho para voltar ao padrão e aviso de contraste.
 *
 * A prévia existe porque "cor principal" não diz onde a cor aparece: o lojista
 * escolhe um tom bonito no seletor e só descobre no site que o botão ficou
 * ilegível. Aqui o botão está do lado do seletor, já pintado.
 */
export function ColorField({
  id,
  label,
  hint,
  value,
  onChange,
  defaultValue,
  preview,
  contrastAgainst,
}: ColorFieldProps) {
  const ta = useTranslations('admin.appearance')
  // O <input type="color"> só aceita #rrggbb — alimentar o texto livre digitado
  // (ex.: hex incompleto) faz o navegador emitir um warning. Damos um valor
  // sempre válido ao seletor; o campo de texto continua sendo a fonte da verdade.
  const valid = HEX.test(value)
  const swatch = valid ? value : '#000000'
  const canReset = Boolean(defaultValue) && value !== defaultValue

  const ratio =
    contrastAgainst && valid ? contrastRatio(value, contrastAgainst) : null
  const lowContrast = ratio !== null && ratio < MIN_CONTRAST

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {canReset && (
          <button
            type="button"
            onClick={() => onChange(defaultValue as string)}
            className="inline-flex items-center gap-1 text-[0.6875rem] text-texto-suave underline-offset-2 transition-colors hover:text-bordo hover:underline"
          >
            <RotateCcw className="size-3" aria-hidden />{ta('preview.resetColor')}</button>
        )}
      </div>
      <p className="mb-2 text-xs text-texto-suave">{hint}</p>

      {/*
        `shrink-0` no seletor: sem ele o flex espremia o input para 16px de
        largura dentro da coluna estreita da grade de três — o axe reprovava
        por target-size, e antes disso a amostra de cor já ficava deformada.
      */}
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="color"
          value={swatch}
          onChange={(e) => onChange(e.target.value)}
          className="size-11 shrink-0 cursor-pointer rounded-md border border-border bg-background p-1"
        />
        <Input
          aria-label={`${label} (hex)`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={ta('preview.colorPlaceholder')}
          className="w-32 font-mono text-sm"
          maxLength={7}
        />
      </div>

      {preview && valid && <ColorPreview kind={preview} color={value} />}

      {lowContrast && (
        <p
          role="status"
          className="mt-2 flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-2 text-[0.6875rem] leading-snug text-amber-900"
        >
          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            Contraste de {ratio?.toFixed(1)}:1 com o texto branco — abaixo dos{' '}
            {MIN_CONTRAST}:1 recomendados. Escureça a cor para o rótulo dos
            botões ficar legível.
          </span>
        </p>
      )}
    </div>
  )
}

/** Amostra do que a cor veste: botão, link e texto — ou o fundo da página. */
function ColorPreview({ kind, color }: { kind: ColorPreviewKind; color: string }) {
  const ta = useTranslations('admin.appearance')
  if (kind === 'background') {
    return (
      <div
        className="mt-3 flex items-center gap-2 rounded-lg border border-border p-3"
        style={{ background: color }}
        aria-hidden
      >
        <span className="text-xs text-texto">{ta('preview.sampleBackground')}</span>
        <span
          className="ml-auto rounded-sm border border-border/60 bg-white px-2 py-1 text-[0.625rem] text-texto-suave"
        >
          card
        </span>
      </div>
    )
  }

  if (kind === 'accent') {
    /*
     * A cor de destaque vai em SUPERFÍCIE (bolinha, filete, chip), nunca em
     * texto pequeno colorido. Era assim antes e o axe reprovou com razão: um
     * dourado claro sobre creme não chega a 4.5:1 — a amostra que deveria
     * ajudar o lojista era ela própria ilegível.
     */
    return (
      <div className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-creme p-3">
        <span
          aria-hidden
          className="size-6 shrink-0 rounded-full"
          style={{ background: color }}
        />
        <span
          aria-hidden
          className="rounded-sm px-2 py-1 text-[0.625rem] font-medium uppercase tracking-wider text-tinta"
          style={{ background: color }}
        >{ta('preview.sampleBadge')}</span>
        <span
          aria-hidden
          className="ml-auto block h-1 w-10 rounded-full"
          style={{ background: color }}
        />
      </div>
    )
  }

  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-creme p-3"
      aria-hidden
    >
      <span
        className="px-3 py-1.5 text-[0.625rem] uppercase tracking-[0.15em] text-white"
        style={{ background: color }}
      >{ta('preview.sampleBuy')}</span>
      <span className="text-xs underline underline-offset-2" style={{ color }}>
        ver coleção
      </span>
      <span className="font-heading text-base" style={{ color }}>
        {ta('preview.sampleHeadline')}
      </span>
    </div>
  )
}
