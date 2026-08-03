import { ImageUploadField } from '@/components/admin/image-upload-field'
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
  function patchImageList(key: 'collectionImages' | 'storyImages', index: number, value: string, length: number) {
    const current = theme[key] ?? []
    const next = Array.from({ length }, (_, itemIndex) => current[itemIndex] ?? '')
    next[index] = value
    patchTheme({ [key]: next })
  }
  return <>
    <AccordionSection title="Imagens de Coleções e Momentos"
      hint="Troque as fotos dos cards exibidos nessas duas seções da página inicial.">
      <div className="space-y-4"><div><h3 className="text-sm font-semibold text-foreground">Seção Coleções</h3>
        <p className="mt-1 text-xs text-texto-suave">Prefira imagens verticais, com proporção 3:4.</p></div>
        <ImageList labels={['Romance', 'Minimal', 'Eventos']} values={theme.collectionImages}
          onChange={(index, value) => patchImageList('collectionImages', index, value, 3)} />
      </div>
      <div className="space-y-4"><div><h3 className="text-sm font-semibold text-foreground">Seção Momentos</h3>
        <p className="mt-1 text-xs text-texto-suave">As cinco imagens aparecem no carrossel ou na esteira.</p></div>
        <ImageList labels={['Pedido de casamento', 'Nova mamãe', 'Aniversário', 'Homenagem', 'Só porque sim']}
          values={theme.storyImages} onChange={(index, value) => patchImageList('storyImages', index, value, 5)} />
      </div>
    </AccordionSection>
    <AccordionSection title="Textos das seções" hint="Frases da home. Deixe vazio para usar o texto padrão.">
      <CountedField id="manifesto-text" label="Frase de marca (manifesto)" value={theme.manifestoText}
        onChange={(manifestoText) => patchTheme({ manifestoText })} maxLength={280} rows={3}
        placeholder="Não vendemos flores. Traduzimos o que não cabe em palavras…" />
      <CountedField id="cta-title" label="Título da chamada final" value={theme.ctaTitle}
        onChange={(ctaTitle) => patchTheme({ ctaTitle })} maxLength={120} placeholder="Faça de hoje um dia inesquecível" />
      <CountedField id="cta-subtitle" label="Subtítulo da chamada final" value={theme.ctaSubtitle}
        onChange={(ctaSubtitle) => patchTheme({ ctaSubtitle })} maxLength={200} rows={2}
        placeholder="Escolha o arranjo, escreva o cartão e diga o endereço…" />
    </AccordionSection>
    <AccordionSection title="Contato e rodapé" hint="Redes sociais, endereço e horários exibidos no rodapé.">
      <div className="grid gap-4 md:grid-cols-2"><div><Label htmlFor="instagram-url">Instagram</Label>
        <Input id="instagram-url" value={theme.instagramUrl}
          onChange={(event) => patchTheme({ instagramUrl: event.target.value })} placeholder="https://instagram.com/sualoja" />
      </div><div><Label htmlFor="facebook-url">Facebook</Label>
        <Input id="facebook-url" value={theme.facebookUrl}
          onChange={(event) => patchTheme({ facebookUrl: event.target.value })} placeholder="https://facebook.com/sualoja" />
      </div></div>
      <CountedField id="footer-address" label="Endereço da loja" value={theme.footerAddress}
        onChange={(footerAddress) => patchTheme({ footerAddress })} maxLength={200}
        placeholder="Rua das Flores, 123 — Centro, São Paulo/SP" />
      <CountedField id="footer-hours" label="Horário de funcionamento"
        hint="Uma linha por período (ex.: “Seg a Sex: 8h às 19h”)." value={theme.footerHours}
        onChange={(footerHours) => patchTheme({ footerHours })} maxLength={160} rows={2}
        placeholder={'Seg a Sex: 8h às 19h\nSábado: 8h às 14h'} />
    </AccordionSection>
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <h2 className="font-heading text-lg text-foreground">Seções da página inicial</h2>
      <p className="text-sm text-texto-suave">Arraste pela alça para reordenar, ou use as setas. O olho riscado esconde a seção da home.</p>
      <HomeSectionsEditor sections={sections} onMove={moveSection} onReorder={reorderSection} onToggle={toggleSection} />
    </section>
  </>
}
