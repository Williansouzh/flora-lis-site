import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface ColorFieldProps {
  id: string
  label: string
  hint: string
  value: string
  onChange: (value: string) => void
}

const HEX = /^#[0-9a-fA-F]{6}$/

/** Par seletor-de-cor + campo hex, com o mesmo valor nos dois. */
export function ColorField({ id, label, hint, value, onChange }: ColorFieldProps) {
  // O <input type="color"> só aceita #rrggbb — alimentar o texto livre digitado
  // (ex.: hex incompleto) faz o navegador emitir um warning. Damos um valor
  // sempre válido ao seletor; o campo de texto continua sendo a fonte da verdade.
  const swatch = HEX.test(value) ? value : '#000000'
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <p className="mb-2 text-xs text-texto-suave">{hint}</p>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={swatch}
          onChange={(e) => onChange(e.target.value)}
          className="size-10 cursor-pointer rounded-md border border-border bg-background p-1"
        />
        <Input
          aria-label={`${label} (hex)`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#7a2e3d"
          className="w-32 font-mono text-sm"
          maxLength={7}
        />
      </div>
    </div>
  )
}
