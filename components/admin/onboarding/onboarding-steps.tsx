import { Check, LoaderCircle, Wand2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import { ColorField } from '@/components/admin/appearance/color-field'
import {
  FONT_PRESET_VARS,
  PERSONALITY_TO_PRESET,
  STORE_GOALS,
  STORE_OCCASIONS,
  STORE_PERSONALITIES,
  THEME_PRESET_DEFINITIONS,
  THEME_PRESETS,
  type StoreGoal,
  type StoreOccasion,
  type StorePersonality,
  type StoreTheme,
  type ThemePreset,
} from '@/types/settings'

const PERSONALITY_HINTS: Record<StorePersonality, string> = {
  romantica: 'Delicada e afetuosa, para casamentos e presentes.',
  sofisticada: 'Elegante e atemporal, como uma revista.',
  natural: 'Orgânica e serena, com plantas e verdes.',
  moderna: 'Clean e urbana, com contraste forte.',
  vibrante: 'Jovem e festiva, com cores quentes.',
}

const OCCASION_HINTS: Record<StoreOccasion, string> = {
  diaADia: 'Arranjos e buquês para presentear no dia a dia.',
  casamentos: 'Decoração e flores para festas e cerimônias.',
  presentes: 'Datas comemorativas: Dia das Mães, Namorados…',
  corporativo: 'Empresas, recorrência e assinaturas.',
}

const GOAL_HINTS: Record<StoreGoal, string> = {
  venderEntregar: 'Receber pedidos e pagamentos pelo site.',
  vitrineWhatsapp: 'Mostrar o catálogo e combinar no WhatsApp.',
  agendaEventos: 'Divulgar workshops e eventos da loja.',
}

export function DiscoveryStep({
  step,
  personality,
  occasions,
  goal,
  region,
  whatsapp,
  choosePersonality,
  toggleOccasion,
  setGoal,
  setRegion,
  setWhatsapp,
}: {
  step: number
  personality: StorePersonality | null
  occasions: Set<StoreOccasion>
  goal: StoreGoal | null
  region: string
  whatsapp: string
  choosePersonality: (value: StorePersonality) => void
  toggleOccasion: (value: StoreOccasion) => void
  setGoal: (value: StoreGoal) => void
  setRegion: (value: string) => void
  setWhatsapp: (value: string) => void
}) {
  const to = useTranslations('admin.onboarding')
  const tt = useTranslations('theme')
  if (step === 0) return (
    <div className="grid gap-3 sm:grid-cols-2">
      {STORE_PERSONALITIES.map((value) => (
        <OptionCard key={value} selected={personality === value}
          onClick={() => choosePersonality(value)} title={tt(`storePersonality.${value}`)}
          hint={PERSONALITY_HINTS[value]}
          swatch={THEME_PRESET_DEFINITIONS[PERSONALITY_TO_PRESET[value]].bundle} />
      ))}
    </div>
  )
  if (step === 1) return (
    <div className="grid gap-3 sm:grid-cols-2">
      {STORE_OCCASIONS.map((value) => (
        <OptionCard key={value} multi selected={occasions.has(value)}
          onClick={() => toggleOccasion(value)} title={tt(`storeOccasion.${value}`)}
          hint={OCCASION_HINTS[value]} />
      ))}
      <p className="col-span-full text-xs text-texto-suave">{to('occasionsHint')}</p>
    </div>
  )
  if (step === 2) return (
    <div className="grid gap-3">
      {STORE_GOALS.map((value) => (
        <OptionCard key={value} selected={goal === value} onClick={() => setGoal(value)}
          title={tt(`storeGoal.${value}`)} hint={GOAL_HINTS[value]} />
      ))}
    </div>
  )
  if (step === 3) return (
    <div className="max-w-md space-y-5">
      <div>
        <Label htmlFor="region">{to('region')}</Label>
        <Input id="region" value={region} onChange={(event) => setRegion(event.target.value)}
          placeholder={to('regionPlaceholder')} maxLength={120} />
        <p className="mt-1 text-xs text-texto-suave">{to('regionHint')}</p>
      </div>
      <div>
        <Label htmlFor="whatsapp">{to('whatsapp')}</Label>
        <Input id="whatsapp" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)}
          placeholder="Ex.: 11987654321" inputMode="numeric" />
        <p className="mt-1 text-xs text-texto-suave">{to('whatsappHint')}</p>
      </div>
    </div>
  )
  return null
}

export function ThemePresetStep({ preset, choosePreset }: {
  preset: ThemePreset
  choosePreset: (value: ThemePreset) => void
}) {
  const to = useTranslations('admin.onboarding')
  const tt = useTranslations('theme')
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {THEME_PRESETS.map((value) => {
        const definition = THEME_PRESET_DEFINITIONS[value]
        return <OptionCard key={value} selected={preset === value}
          onClick={() => choosePreset(value)} title={definition.label}
          hint={definition.description} swatch={definition.bundle} />
      })}
    </div>
  )
}

export function ThemeDetailsStep({
  theme, storeName, aiCopyEnabled, generatingCopy, patchTheme, generateCopy,
}: {
  theme: Partial<StoreTheme>
  storeName: string
  aiCopyEnabled?: boolean
  generatingCopy: boolean
  patchTheme: (patch: Partial<StoreTheme>) => void
  generateCopy: () => void
}) {
  const to = useTranslations('admin.onboarding')
  const tt = useTranslations('theme')
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <ColorField id="ob-primary" label={to('colors.primary')} hint={to('colors.primaryHint')}
            value={theme.primaryColor ?? '#000000'} onChange={(value) => patchTheme({ primaryColor: value })} />
          <ColorField id="ob-accent" label={to('colors.accent')} hint={to('colors.accentHint')}
            value={theme.accentColor ?? '#000000'} onChange={(value) => patchTheme({ accentColor: value })} />
          <ColorField id="ob-bg" label={to('colors.background')} hint={to('colors.backgroundHint')}
            value={theme.backgroundColor ?? '#ffffff'} onChange={(value) => patchTheme({ backgroundColor: value })} />
        </div>
        <ImageUploadField label={to('logo')} hint={to('logoHint')}
          value={theme.logoUrl ?? ''} onChange={(logoUrl) => patchTheme({ logoUrl })} />
        {aiCopyEnabled && (
          <button type="button" onClick={generateCopy} disabled={generatingCopy}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dourado/50 bg-dourado/5 px-4 py-2 text-sm font-medium text-bordo transition-colors hover:bg-dourado/10 disabled:opacity-60">
            {generatingCopy ? <LoaderCircle className="size-4 animate-spin" /> : <Wand2 className="size-4 text-dourado" />}
            Gerar textos com IA a partir do meu perfil
          </button>
        )}
        <TextField id="ob-tagline" label={to('tagline')} value={theme.tagline ?? ''}
          maxLength={80} onChange={(tagline) => patchTheme({ tagline })} />
        <TextField id="ob-hero-title" label={to('heroTitle')} value={theme.heroTitle ?? ''}
          maxLength={80} onChange={(heroTitle) => patchTheme({ heroTitle })} />
        <div>
          <Label htmlFor="ob-hero-sub">{to('heroSubtitle')}</Label>
          <Textarea id="ob-hero-sub" value={theme.heroSubtitle ?? ''}
            onChange={(event) => patchTheme({ heroSubtitle: event.target.value })} rows={2} maxLength={160} />
        </div>
      </div>
      <ThemePreview theme={theme} storeName={storeName} />
    </div>
  )
}

function TextField({ id, label, value, maxLength, onChange }: {
  id: string; label: string; value: string; maxLength: number; onChange: (value: string) => void
}) {
  const to = useTranslations('admin.onboarding')
  const tt = useTranslations('theme')
  return <div><Label htmlFor={id}>{label}</Label><Input id={id} value={value}
    onChange={(event) => onChange(event.target.value)} maxLength={maxLength} /></div>
}

export function OptionCard({ title, hint, selected, onClick, multi, swatch }: {
  title: string; hint: string; selected: boolean; onClick: () => void; multi?: boolean
  swatch?: { primaryColor: string; accentColor: string; backgroundColor: string }
}) {
  const to = useTranslations('admin.onboarding')
  const tt = useTranslations('theme')
  return (
    <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected} onClick={onClick}
      className={cn('flex items-start gap-3 rounded-xl border p-4 text-left transition-colors',
        selected ? 'border-vinho bg-rosa-suave/40' : 'border-border hover:border-vinho/50')}>
      {swatch && <span className="mt-0.5 flex shrink-0 gap-1" aria-hidden>
        {[swatch.backgroundColor, swatch.primaryColor, swatch.accentColor].map((color, index) =>
          <span key={index} className="size-5 rounded-full border border-black/10" style={{ backgroundColor: color }} />)}
      </span>}
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs text-texto-suave">{hint}</span></span>
      <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border',
        selected ? 'border-vinho bg-vinho text-white' : 'border-border')} aria-hidden>
        {selected && <Check className="size-3.5" />}
      </span>
    </button>
  )
}

export function ThemePreview({ theme, storeName }: { theme: Partial<StoreTheme>; storeName: string }) {
  const to = useTranslations('admin.onboarding')
  const tt = useTranslations('theme')
  const headingFont = theme.fontPreset ? FONT_PRESET_VARS[theme.fontPreset].heading : undefined
  const radius = theme.cornerStyle === 'reto' ? 2 : theme.cornerStyle === 'suave' ? 8 : 16
  return <div className="lg:sticky lg:top-8">
    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-texto-suave">{to('preview')}</p>
    <div className="overflow-hidden rounded-xl border border-border shadow-sm" style={{ backgroundColor: theme.backgroundColor }}>
      <div className="flex items-center justify-between px-4 py-3" style={{ color: theme.primaryColor }}>
        <span className="text-sm font-medium" style={{ fontFamily: headingFont }}>
          {theme.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={theme.logoUrl} alt={storeName} className="h-6 w-auto" />
          ) : storeName}
        </span>
        <span className="size-2 rounded-full" style={{ backgroundColor: theme.accentColor }} />
      </div>
      <div className="px-4 pb-6 pt-2">
        <h3 className="text-2xl leading-tight" style={{ color: theme.primaryColor, fontFamily: headingFont }}>{theme.heroTitle || to('heroTitle')}</h3>
        <p className="mt-2 text-sm" style={{ color: theme.primaryColor, opacity: 0.75 }}>{theme.heroSubtitle || 'Subtítulo do banner da sua loja.'}</p>
        <span className="mt-4 inline-block px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}>{to('previewCta')}</span>
      </div>
    </div>
  </div>
}
