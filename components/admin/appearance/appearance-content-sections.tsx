import { ImageUploadField } from '@/components/admin/image-upload-field'
import { useTranslations } from 'next-intl'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { HomeSection, StoreTheme } from '@/types/settings'
import { AccordionSection } from './accordion-section'
import { CountedField } from './counted-field'
import { HomeSectionsEditor } from './home-sections-editor'

type PatchTheme = (patch: Partial<StoreTheme>) => void

function ImageList({ labels, values, onChange }: {
  labels: string[]; values?: string[]; onChange: (index: number, value: string) => void
}) {
  const ta = useTranslations('admin.appearance')
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
    {labels.map((label, index) => <ImageUploadField key={label} label={label}
      value={values?.[index] ?? ''} onChange={(value) => onChange(index, value)} />)}
  </div>
}

export function AppearanceContentSections({ theme, sections, patchTheme, moveSection, reorderSection, toggleSection }: {
  theme: StoreTheme; sections: HomeSection[]; patchTheme: PatchTheme
  moveSection: (index: number, direction: -1 | 1) => void
  reorderSection: (from: number, to: number) => void
  toggleSection: (index: number) => void
}) {
  const ta = useTranslations('admin.appearance')
  function patchImageList(key: 'collectionImages' | 'storyImages', index: number, value: string, length: number) {
    const current = theme[key] ?? []
    const next = Array.from({ length }, (_, itemIndex) => current[itemIndex] ?? '')
    next[index] = value
    patchTheme({ [key]: next })
  }
  return <>
    <AccordionSection title={ta('content.images')}
      hint={ta('content.imagesHelper')}>
      <div className="space-y-4"><div><h3 className="text-sm font-semibold text-foreground">{ta('content.collections')}</h3>
        <p className="mt-1 text-xs text-texto-suave">{ta('content.collectionsHelper')}</p></div>
        <ImageList labels={['Romance', 'Minimal', 'Eventos']} values={theme.collectionImages}
          onChange={(index, value) => patchImageList('collectionImages', index, value, 3)} />
      </div>
      <div className="space-y-4"><div><h3 className="text-sm font-semibold text-foreground">{ta('content.moments')}</h3>
        <p className="mt-1 text-xs text-texto-suave">{ta('content.momentsHelper')}</p></div>
        <ImageList labels={['Pedido de casamento', 'Nova mamãe', 'Aniversário', 'Homenagem', 'Só porque sim']}
          values={theme.storyImages} onChange={(index, value) => patchImageList('storyImages', index, value, 5)} />
      </div>
    </AccordionSection>
    <AccordionSection title={ta('content.texts')} hint={ta('content.textsHelper')}>
      <CountedField id="manifesto-text" label={ta('content.manifesto')} value={theme.manifestoText}
        onChange={(manifestoText) => patchTheme({ manifestoText })} maxLength={280} rows={3}
        placeholder={ta('content.manifestoPlaceholder')} />
      <CountedField id="cta-title" label={ta('content.finalCtaTitle')} value={theme.ctaTitle}
        onChange={(ctaTitle) => patchTheme({ ctaTitle })} maxLength={120} placeholder={ta('content.finalCtaTitlePlaceholder')} />
      <CountedField id="cta-subtitle" label={ta('content.finalCtaSubtitle')} value={theme.ctaSubtitle}
        onChange={(ctaSubtitle) => patchTheme({ ctaSubtitle })} maxLength={200} rows={2}
        placeholder={ta('content.finalCtaSubtitlePlaceholder')} />
    </AccordionSection>
    <AccordionSection title={ta('footer.section')} hint={ta('footer.description')}>
      <div className="grid gap-4 md:grid-cols-2"><div><Label htmlFor="instagram-url">{ta('footer.instagram')}</Label>
        <Input id="instagram-url" value={theme.instagramUrl}
          onChange={(event) => patchTheme({ instagramUrl: event.target.value })} placeholder="https://instagram.com/sualoja" />
      </div><div><Label htmlFor="facebook-url">{ta('footer.facebook')}</Label>
        <Input id="facebook-url" value={theme.facebookUrl}
          onChange={(event) => patchTheme({ facebookUrl: event.target.value })} placeholder="https://facebook.com/sualoja" />
      </div></div>
      <CountedField id="footer-address" label={ta('footer.address')} value={theme.footerAddress}
        onChange={(footerAddress) => patchTheme({ footerAddress })} maxLength={200}
        placeholder={ta('footer.addressPlaceholder')} />
      <CountedField id="footer-hours" label={ta('footer.hours')}
        hint={ta('footer.hoursHelper')} value={theme.footerHours}
        onChange={(footerHours) => patchTheme({ footerHours })} maxLength={160} rows={2}
        placeholder={'Seg a Sex: 8h às 19h\nSábado: 8h às 14h'} />
    </AccordionSection>
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <h2 className="font-heading text-lg text-foreground">{ta('content.homeSections')}</h2>
      <p className="text-sm text-texto-suave">Arraste pela alça para reordenar, ou use as setas. O olho riscado esconde a seção da home.</p>
      <HomeSectionsEditor sections={sections} onMove={moveSection} onReorder={reorderSection} onToggle={toggleSection} />
    </section>
  </>
}
