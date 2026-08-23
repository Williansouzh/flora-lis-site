'use client'

import { useRef } from 'react'
import { useTranslations } from 'next-intl'
import { MessageSquareText, RotateCcw, TriangleAlert } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import type { BrandTone } from '@/types/brand-tone'
import { BRAND_TONE_DEFINITIONS } from '@/types/brand-tone'
import {
  defaultMessageBody,
  MESSAGE_TEMPLATE_DEFINITIONS,
  previewTemplate,
  TEMPLATE_VARIABLES,
  unknownVariables,
  type MessageTemplate,
  type MessageTemplateKey,
} from '@/types/message-templates'

/**
 * Seção "Textos de comunicação": os templates que a loja envia ao cliente.
 *
 * Cada texto tem um padrão que vem do TOM DA MARCA — a mesma confirmação de
 * pedido soa afetuosa numa loja de presentes e formal numa funerária. O campo
 * nasce vazio mostrando o padrão como placeholder: escrever é sobrescrever;
 * apagar é voltar ao padrão. Não existe estado "texto vazio vai para o
 * cliente".
 */
export function MessageTemplatesPanel({
  templates,
  tone,
  onChange,
}: {
  templates: MessageTemplate[]
  tone?: BrandTone
  onChange: (key: MessageTemplateKey, body: string) => void
}) {
  const ta = useTranslations('admin.appearance')
  return (
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg text-foreground">
          <MessageSquareText className="size-5 text-bordo" /> Textos de
          comunicação
        </h2>
        <p className="text-sm text-texto-suave">
          {tone ? (
            <>
              Os textos abaixo já seguem o tom{' '}
              <strong className="text-foreground">
                {BRAND_TONE_DEFINITIONS[tone].label}
              </strong>
              . Escreva por cima quando quiser a sua própria voz.
            </>
          ) : (
            <>
              Deixe em branco para usar o texto padrão. Escolher um tom da marca
              troca todos os padrões de uma vez.
            </>
          )}
        </p>
      </div>

      <div className="space-y-5">
        {templates.map((template) => (
          <TemplateEditor
            key={template.key}
            template={template}
            tone={tone}
            onChange={onChange}
          />
        ))}
      </div>
    </section>
  )
}

function TemplateEditor({
  template,
  tone,
  onChange,
}: {
  template: MessageTemplate
  tone?: BrandTone
  onChange: (key: MessageTemplateKey, body: string) => void
}) {
  const ta = useTranslations('admin.appearance')
  const definition = MESSAGE_TEMPLATE_DEFINITIONS[template.key]
  const fallback = defaultMessageBody(template.key, tone)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const custom = template.body.trim().length > 0
  const effective = custom ? template.body : fallback
  const invalid = custom ? unknownVariables(template.body, template.key) : []
  const id = `template-${template.key}`

  /**
   * Insere a variável na posição do cursor — e não no fim. Um template é
   * escrito no meio da frase ("Olá, |! Seu pedido…"), e obrigar a recortar e
   * colar transformaria o atalho em estorvo.
   */
  function insertVariable(name: string) {
    const token = `{{${name}}}`
    const field = textareaRef.current
    const base = custom ? template.body : fallback
    if (!field) {
      onChange(template.key, `${base}${token}`)
      return
    }
    const start = field.selectionStart ?? base.length
    const end = field.selectionEnd ?? base.length
    const next = `${base.slice(0, start)}${token}${base.slice(end)}`
    onChange(template.key, next)
    // O React repinta depois; reposicionar o cursor precisa vir a seguir.
    requestAnimationFrame(() => {
      field.focus()
      const caret = start + token.length
      field.setSelectionRange(caret, caret)
    })
  }

  return (
    <div className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Label htmlFor={id}>{definition.label}</Label>
        <span className="text-xs text-texto-suave">
          {effective.length}/{definition.maxLength}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-texto-suave">{definition.hint}</p>

      <Textarea
        id={id}
        ref={textareaRef}
        rows={3}
        maxLength={definition.maxLength}
        value={template.body}
        placeholder={fallback}
        onChange={(event) => onChange(template.key, event.target.value)}
        className="mt-2"
      />

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-texto-suave">{ta('messages.insert')}</span>
        {definition.variables.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => insertVariable(name)}
            title={TEMPLATE_VARIABLES[name].label}
            className="rounded-full border border-border px-2 py-0.5 font-mono text-[0.6875rem] text-bordo transition-colors hover:border-vinho/60 hover:bg-rosa-suave/40"
          >
            {`{{${name}}}`}
          </button>
        ))}
        {custom && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => onChange(template.key, '')}
          >
            <RotateCcw className="size-3.5" />{ta('messages.useDefault')}</Button>
        )}
      </div>

      {invalid.length > 0 && (
        <p
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            {invalid.map((name) => `{{${name}}}`).join(', ')} não{' '}
            {invalid.length === 1 ? 'existe' : 'existem'} neste texto e{' '}
            {invalid.length === 1 ? 'sairá' : 'sairão'} em branco para o
            cliente. Use os botões acima.
          </span>
        </p>
      )}

      {/*
        Amostra com valores de exemplo. Um template só é revisável quando se lê
        a frase montada — ninguém percebe uma vírgula faltando olhando para
        `{{cliente_nome}}`.
      */}
      <p className="mt-3 rounded-md bg-creme/60 px-3 py-2 text-sm italic text-foreground">
        {previewTemplate(effective)}
      </p>
    </div>
  )
}
