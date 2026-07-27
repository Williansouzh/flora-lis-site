import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

/**
 * Campo de texto com contador de caracteres.
 *
 * Os textos da vitrine têm limite real (o DTO da API recusa acima dele) e são
 * frases de layout: um título de hero com 118 de 120 caracteres cabe no banco
 * e estoura o banner. O contador mostra o teto antes de o lojista bater nele —
 * sem contador, o campo simplesmente para de aceitar letras, o que parece bug.
 */
export function CountedField({
  id,
  label,
  hint,
  value,
  onChange,
  maxLength,
  placeholder,
  rows,
}: {
  id: string
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  maxLength: number
  placeholder?: string
  /** Presente = área de texto de N linhas; ausente = campo de uma linha. */
  rows?: number
}) {
  const used = value.length
  // 85% é onde vale a pena chamar atenção: perto o bastante para reescrever,
  // longe o bastante para não piscar amarelo o tempo todo.
  const nearLimit = used >= maxLength * 0.85

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span
          className={cn(
            'shrink-0 text-[0.6875rem] tabular-nums',
            nearLimit ? 'text-amber-700' : 'text-texto-suave',
          )}
        >
          {used}/{maxLength}
        </span>
      </div>
      {hint && <p className="mb-2 mt-1 text-xs text-texto-suave">{hint}</p>}
      {rows ? (
        <Textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
        />
      ) : (
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={maxLength}
          placeholder={placeholder}
        />
      )}
    </div>
  )
}
