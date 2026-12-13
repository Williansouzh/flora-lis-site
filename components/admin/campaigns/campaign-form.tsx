import { LoaderCircle, Megaphone, Sparkles, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormField } from '@/components/ui/form-field'
import { RadioCardGroup } from '@/components/ui/radio-card-group'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import { ColorField } from '@/components/admin/appearance/color-field'
import { CAMPAIGN_TEMPLATES, type Campaign, type CampaignLayout } from '@/types/campaign'
import type { Product } from '@/types/product'
import { ProductPicker, ToggleRow } from './campaign-controls'
import { useCampaignForm } from './use-campaign-form'
import { useTranslations } from 'next-intl'

export function CampaignForm({
  campaign,
  products,
  aiCopyEnabled,
  onCancel,
  onSaved,
}: {
  campaign: Campaign | null
  products: Product[]
  aiCopyEnabled: boolean
  onCancel: () => void
  onSaved: (c: Campaign) => void
}) {
  const t = useTranslations('admin.campaigns')
  const { form, patch, saving, generating, error, applyTemplate, generateCopy, save } =
    useCampaignForm(campaign, onSaved)

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Megaphone className="size-6 text-bordo" />
        <h1 className="font-heading text-3xl text-bordo">
          {campaign ? 'Editar campanha' : 'Nova campanha'}
        </h1>
      </header>

      {/* Templates */}
      {!campaign && (
        <section className="rounded-xl border border-dourado/40 bg-dourado/5 p-5">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium text-bordo">
            <Sparkles className="size-4 text-dourado" /> {t('form.presetHint')}
          </p>
          <div className="flex flex-wrap gap-2">
            {CAMPAIGN_TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => applyTemplate(t)}
                className="flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-sm transition-colors hover:border-vinho/50"
              >
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: t.accentColor }}
                  aria-hidden
                />
                {t.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {aiCopyEnabled && (
        <button
          type="button"
          onClick={generateCopy}
          disabled={generating}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dourado/50 bg-dourado/5 px-4 py-2.5 text-sm font-medium text-bordo transition-colors hover:bg-dourado/10 disabled:opacity-60"
        >
          {generating ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Wand2 className="size-4 text-dourado" />
          )}
          Gerar hero, faixa e coleção com IA a partir do nome da campanha
        </button>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Coluna 1 — básico + hero */}
        <FormSection title={t('form.identity')}>
          <div className="space-y-4">
            <FormField id="c-name" label={t('form.name')}>
              <Input
                value={form.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder={t('form.namePlaceholder')}
                maxLength={120}
              />
            </FormField>
            <FormGrid>
              <FormGridItem span={6}>
                <FormField id="c-start" label={t('form.start')}>
                  <Input
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(e) => patch({ startsAt: e.target.value })}
                  />
                </FormField>
              </FormGridItem>
              <FormGridItem span={6}>
                <FormField id="c-end" label={t('form.end')}>
                  <Input
                    type="datetime-local"
                    value={form.endsAt}
                    onChange={(e) => patch({ endsAt: e.target.value })}
                  />
                </FormField>
              </FormGridItem>
            </FormGrid>
            <ColorField
              id="c-accent"
              label={t('form.accentColor')}
              hint={t('form.accentHelper')}
              value={form.accentColor || '#c67b6a'}
              onChange={(v) => patch({ accentColor: v })}
            />
            <FormField id="c-layout" label={t('form.layout')} helper={t('form.layoutHelper')}>
              <RadioCardGroup
                id="c-layout"
                className="grid-cols-1 sm:grid-cols-2"
                value={form.layout}
                onChange={(value) => patch({ layout: value as CampaignLayout })}
                options={[
                  { value: 'padrao', label: t('form.layoutDefault'), description: t('form.layoutDefaultHint') },
                  { value: 'em_flor', label: t('form.layoutEmFlor'), description: t('form.layoutEmFlorHint') },
                  { value: 'flor_centro', label: t('form.layoutFlorCentro'), description: t('form.layoutFlorCentroHint') },
                  { value: 'flor_cheia', label: t('form.layoutFlorCheia'), description: t('form.layoutFlorCheiaHint') },
                  { value: 'flor_editorial', label: t('form.layoutFlorEditorial'), description: t('form.layoutFlorEditorialHint') },
                  { value: 'flor_slides', label: t('form.layoutFlorSlides'), description: t('form.layoutFlorSlidesHint') },
                ]}
              />
            </FormField>
            <FormField id="c-hero-title" label={t('form.heroTitle')}>
              <Input
                value={form.heroTitle}
                onChange={(e) => patch({ heroTitle: e.target.value })}
                maxLength={120}
              />
            </FormField>
            <FormField id="c-hero-sub" label={t('form.heroSubtitle')}>
              <Textarea
                value={form.heroSubtitle}
                onChange={(e) => patch({ heroSubtitle: e.target.value })}
                rows={2}
                maxLength={200}
              />
            </FormField>
            <ImageUploadField
              label={t('form.heroImage')}
              hint={t('form.heroImageHelper')}
              value={form.heroImage}
              onChange={(url) => patch({ heroImage: url })}
            />
            <FormGrid>
              <FormGridItem span={6}>
                <FormField id="c-cta" label={t('form.ctaLabel')}>
                  <Input
                    value={form.ctaLabel}
                    onChange={(e) => patch({ ctaLabel: e.target.value })}
                    maxLength={60}
                  />
                </FormField>
              </FormGridItem>
              <FormGridItem span={6}>
                <FormField id="c-cta-href" label={t('form.ctaHref')} helper={t('form.ctaHrefHelper')}>
                  <Input
                    value={form.ctaHref}
                    onChange={(e) => patch({ ctaHref: e.target.value })}
                    placeholder={t('form.ctaHrefPlaceholder')}
                  />
                </FormField>
              </FormGridItem>
            </FormGrid>
          </div>
        </FormSection>

        {/* Coluna 2 — faixa + coleção + publicação */}
        <FormSection title={t('form.bannerAndCollection')}>
          <div className="space-y-4">
            <FormField id="c-announce" label={t('form.announcement')}>
              <Input
                value={form.announcementText}
                onChange={(e) => patch({ announcementText: e.target.value })}
                placeholder={t('form.announcementPlaceholder')}
                maxLength={160}
              />
            </FormField>
            <ToggleRow
              label={t('form.showCountdown')}
              checked={form.showCountdown}
              onChange={(v) => patch({ showCountdown: v })}
            />
            <FormField id="c-coll" label={t('form.collectionTitle')}>
              <Input
                value={form.collectionTitle}
                onChange={(e) => patch({ collectionTitle: e.target.value })}
                placeholder={t('form.collectionTitlePlaceholder')}
                maxLength={120}
              />
            </FormField>

            <ProductPicker
              products={products}
              selected={form.productIds}
              onChange={(ids) => patch({ productIds: ids })}
            />

            <div className="border-t border-border pt-4">
              <ToggleRow
                label={t('form.publish')}
                checked={form.published}
                onChange={(v) => patch({ published: v })}
              />
              <p className="mt-1 text-xs text-texto-suave">{t('form.publishHelper')}</p>
            </div>
          </div>
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <footer className="flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          {t('form.cancel')}
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving && <LoaderCircle className="size-4 animate-spin" />}
          {campaign ? 'Salvar alterações' : 'Criar campanha'}
        </Button>
      </footer>
    </div>
  )
}
