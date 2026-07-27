import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * Bloco recolhível construído sobre `<details>`/`<summary>`.
 *
 * Nativo de propósito: expandir/recolher já vem com semântica, teclado e
 * busca-na-página do navegador (o Chrome abre o `<details>` fechado ao achar
 * texto dentro). Uma versão em React custaria estado, ARIA manual e bundle
 * para entregar menos.
 */
export function AccordionSection({
  title,
  hint,
  defaultOpen = false,
  children,
}: {
  title: string
  hint?: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  return (
    <details
      open={defaultOpen}
      className="group rounded-xl border border-border bg-background [&[open]>summary]:border-b [&[open]>summary]:border-border"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-6 py-4 transition-colors hover:bg-creme/50">
        <span>
          <span className="block font-heading text-lg text-foreground">{title}</span>
          {hint && (
            <span className="mt-0.5 block text-xs text-texto-suave">{hint}</span>
          )}
        </span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-texto-suave transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="space-y-4 px-6 py-5">{children}</div>
    </details>
  )
}
