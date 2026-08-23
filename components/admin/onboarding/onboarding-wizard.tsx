'use client'

import { ArrowLeft, ArrowRight, Check, LoaderCircle, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import type { StoreProfile } from '@/types/settings'
import {
  LAST_ONBOARDING_STEP,
  ONBOARDING_STEPS,
} from './onboarding-model'
import {
  DiscoveryStep,
  ThemeDetailsStep,
  ThemePresetStep,
} from './onboarding-steps'
import { useOnboardingWizard } from './use-onboarding-wizard'

interface OnboardingWizardProps {
  storeName: string
  initialProfile?: StoreProfile
  aiCopyEnabled?: boolean
}

export function OnboardingWizard({
  storeName,
  initialProfile,
  aiCopyEnabled,
}: OnboardingWizardProps) {
  const to = useTranslations('admin.onboarding')
  const wizard = useOnboardingWizard({ initialProfile })
  const current = ONBOARDING_STEPS[wizard.step]
  const canAdvance = wizard.step !== 0 || wizard.personality !== null

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 py-8">
      <header className="mb-8">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-sm font-medium text-dourado">
            <Sparkles className="size-4" /> {current.phase}
          </span>
          <button type="button" onClick={wizard.skip} disabled={wizard.saving}
            className="text-xs text-texto-suave underline underline-offset-4 hover:text-foreground disabled:opacity-50">{to('wizard.skip')}</button>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {ONBOARDING_STEPS.map((_, index) => (
            <span key={index} className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              index <= wizard.step ? 'bg-vinho' : 'bg-border',
            )} />
          ))}
        </div>
        <h1 className="mt-6 font-heading text-3xl text-vinho">{current.title}</h1>
        <p className="mt-1 text-sm text-texto-suave">
          Passo {wizard.step + 1} de {ONBOARDING_STEPS.length} · configurando <strong>{storeName}</strong>
        </p>
      </header>

      <div className="flex-1">
        {wizard.step < 4 && (
          <DiscoveryStep
            step={wizard.step}
            personality={wizard.personality}
            occasions={wizard.occasions}
            goal={wizard.goal}
            region={wizard.region}
            whatsapp={wizard.whatsapp}
            choosePersonality={wizard.choosePersonality}
            toggleOccasion={wizard.toggleOccasion}
            setGoal={wizard.setGoal}
            setRegion={wizard.setRegion}
            setWhatsapp={wizard.setWhatsapp}
          />
        )}
        {wizard.step === 4 && (
          <ThemePresetStep preset={wizard.preset} choosePreset={wizard.choosePreset} />
        )}
        {wizard.step === 5 && (
          <ThemeDetailsStep
            theme={wizard.theme}
            storeName={storeName}
            aiCopyEnabled={aiCopyEnabled}
            generatingCopy={wizard.generatingCopy}
            patchTheme={wizard.patchTheme}
            generateCopy={wizard.generateCopy}
          />
        )}
      </div>

      {wizard.error && <p role="alert" className="mt-6 text-sm text-destructive">{wizard.error}</p>}

      <footer className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-6">
        <Button type="button" variant="ghost"
          onClick={() => wizard.setStep((step) => Math.max(0, step - 1))}
          disabled={wizard.step === 0 || wizard.saving}>
          <ArrowLeft className="size-4" />{to('wizard.back')}</Button>
        {wizard.step < LAST_ONBOARDING_STEP ? (
          <Button type="button"
            onClick={() => wizard.setStep((step) => Math.min(LAST_ONBOARDING_STEP, step + 1))}
            disabled={!canAdvance}>{to('wizard.next')}<ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button type="button" onClick={wizard.finish} disabled={wizard.saving}>
            {wizard.saving && <LoaderCircle className="size-4 animate-spin" />}
            <Check className="size-4" />{to('wizard.finish')}</Button>
        )}
      </footer>
    </div>
  )
}
