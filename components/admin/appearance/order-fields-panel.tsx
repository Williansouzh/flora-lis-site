'use client'

import { ClipboardList } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { ToggleField } from '@/components/ui/toggle-field'
import {
  ORDER_FIELD_GROUPS,
  type OrderFieldConfig,
  type OrderFieldKey,
} from '@/types/order-fields'

/**
 * Seção "Campos do pedido": o que o formulário PERGUNTA muda por segmento —
 * uma floricultura funerária precisa do horário do velório, uma corporativa
 * precisa do CNPJ, e nenhuma das duas precisa da outra pergunta.
 *
 * Cada grupo ligado aparece no checkout da vitrine E no PDV, a partir da mesma
 * definição (`types/order-fields.ts`). A lista dos campos concretos fica
 * visível aqui porque "Dados do falecido" não diz quais perguntas entram.
 */
export function OrderFieldsPanel({
  fields,
  onToggle,
  onToggleRequired,
}: {
  fields: OrderFieldConfig[]
  onToggle: (key: OrderFieldKey) => void
  onToggleRequired: (key: OrderFieldKey) => void
}) {
  const ta = useTranslations('admin.appearance')
  const enabledCount = fields.filter((field) => field.enabled).length

  return (
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg text-foreground">
          <ClipboardList className="size-5 text-bordo" /> {ta('orderFields.title')}
        </h2>
        <p className="text-sm text-texto-suave">
          Perguntas extras que aparecem no checkout da loja e no PDV.{' '}
          {enabledCount === 0
            ? 'Nenhuma ligada — o formulário está no padrão.'
            : `${enabledCount} ${enabledCount === 1 ? 'ligada' : 'ligadas'}.`}
        </p>
      </div>

      <ul className="space-y-3">
        {fields.map((field) => {
          const group = ORDER_FIELD_GROUPS[field.key]
          return (
            <li
              key={field.key}
              className={cn(
                'rounded-lg border p-3 transition-colors',
                field.enabled ? 'border-vinho/50 bg-rosa-suave/20' : 'border-border',
              )}
            >
              <ToggleField
                id={`order-field-${field.key}`}
                label={group.label}
                description={group.hint}
                checked={field.enabled}
                onCheckedChange={() => onToggle(field.key)}
                className="border-0 bg-transparent px-0 py-0"
              />

              {field.enabled && (
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  {group.operational ? (
                    /*
                      Grupo operacional não coleta texto: é uma regra da loja.
                      Dizê-lo aqui evita que o lojista procure no checkout um
                      campo que, por definição, nunca vai aparecer lá.
                    */
                    <p className="text-xs text-texto-suave">
                      Regra interna da equipe — não aparece no formulário do
                      cliente.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-texto-suave">
                        Perguntas incluídas:{' '}
                        <span className="text-foreground">
                          {group.inputs.map((input) => input.label).join(' · ')}
                        </span>
                      </p>
                      <ToggleField
                        id={`order-field-required-${field.key}`}
                        label={ta('orderFields.required')}
                        description={`Sem "${group.inputs[0]?.label}" o cliente não conclui o pedido.`}
                        checked={field.required}
                        onCheckedChange={() => onToggleRequired(field.key)}
                        className="border-0 bg-transparent px-0 py-0"
                      />
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
