import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HOME_SECTION_LABELS, type HomeSection } from '@/types/settings'

/** Liga/desliga e reordena as seções da página inicial da loja. */
export function HomeSectionsEditor({
  sections,
  onMove,
  onToggle,
}: {
  sections: HomeSection[]
  onMove: (index: number, delta: -1 | 1) => void
  onToggle: (index: number) => void
}) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {sections.map((section, index) => (
        <li
          key={section.key}
          className="flex items-center justify-between gap-3 px-4 py-3"
        >
          <span
            className={
              section.enabled ? 'font-medium text-foreground' : 'text-texto-suave line-through'
            }
          >
            {HOME_SECTION_LABELS[section.key]}
          </span>
          <span className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onMove(index, -1)}
              disabled={index === 0}
              aria-label={`Mover ${HOME_SECTION_LABELS[section.key]} para cima`}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onMove(index, 1)}
              disabled={index === sections.length - 1}
              aria-label={`Mover ${HOME_SECTION_LABELS[section.key]} para baixo`}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onToggle(index)}
              aria-label={
                section.enabled
                  ? `Ocultar ${HOME_SECTION_LABELS[section.key]}`
                  : `Exibir ${HOME_SECTION_LABELS[section.key]}`
              }
            >
              {section.enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </Button>
          </span>
        </li>
      ))}
    </ul>
  )
}
