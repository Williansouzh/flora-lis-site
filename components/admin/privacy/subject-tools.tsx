'use client'

import { useActionState, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormStatus } from 'react-dom'
import { Download, LoaderCircle, ShieldAlert, UserSearch } from 'lucide-react'
import {
  eraseSubjectAction,
  exportSubjectAction,
  type SubjectEraseState,
  type SubjectExportState,
} from '@/app/admin/(dashboard)/privacidade/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'

function ExportSubmit() {
  const ts = useTranslations('admin.privacy')
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="outline" disabled={pending}>
      {pending ? (
        <LoaderCircle className="size-4 animate-spin" />
      ) : (
        <Download className="size-4" />
      )}
      Exportar dados
    </Button>
  )
}

function EraseSubmit() {
  const ts = useTranslations('admin.privacy')
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="destructive" disabled={pending}>
      {pending && <LoaderCircle className="size-4 animate-spin" />}
      Confirmar exclusão
    </Button>
  )
}

/** Baixa o JSON exportado com um nome legível. */
function downloadExport(data: SubjectExportState['data']) {
  if (!data) return
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `titular-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * Ferramentas LGPD do lojista para titulares SEM conta (checkout convidado)
 * que solicitam acesso ou exclusão pelos canais de atendimento. Identifica o
 * titular por e-mail e/ou telefone exatos.
 */
export function SubjectTools() {
  const ts = useTranslations('admin.privacy')
  const [exportState, exportAction] = useActionState<SubjectExportState, FormData>(
    exportSubjectAction,
    {},
  )
  const [eraseState, eraseAction] = useActionState<SubjectEraseState, FormData>(
    eraseSubjectAction,
    {},
  )
  const [confirmContact, setConfirmContact] = useState<{
    email: string
    phone: string
  } | null>(null)

  return (
    <div className="space-y-6">
      {/* Exportar */}
      <section className="rounded-xl border border-border bg-background p-6">
        <h2 className="mb-1 flex items-center gap-2 font-heading text-lg text-foreground">
          <UserSearch className="size-5 text-bordo" />{ts('export.title')}</h2>
        <p className="mb-4 text-sm text-texto-suave">
          Informe o e-mail e/ou o telefone usados nos pedidos. O arquivo reúne
          conta (se houver), pedidos e inscrições em eventos.
        </p>
        <form action={exportAction} className="grid gap-4 md:grid-cols-3">
          <div>
            <Label htmlFor="export-email">{ts('export.email')}</Label>
            <Input id="export-email" name="email" type="email" placeholder={ts('export.emailPlaceholder')} />
          </div>
          <div>
            <Label htmlFor="export-phone">{ts('export.phone')}</Label>
            <Input id="export-phone" name="phone" placeholder="(11) 99999-9999" />
          </div>
          <div className="flex items-end">
            <ExportSubmit />
          </div>
        </form>
        {exportState.error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {exportState.error}
          </p>
        )}
        {exportState.data && (
          <div className="mt-4 rounded-lg border border-border bg-creme/40 px-4 py-3 text-sm">
            <p className="text-foreground">
              {exportState.data.account ? 'Titular com conta. ' : 'Titular sem conta. '}
              {exportState.data.orders.length} pedido(s),{' '}
              {exportState.data.eventRegistrations.length} inscrição(ões).
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => downloadExport(exportState.data)}
            >
              <Download className="size-4" />{ts('export.download')}</Button>
          </div>
        )}
      </section>

      {/* Excluir */}
      <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
        <h2 className="mb-1 flex items-center gap-2 font-heading text-lg text-foreground">
          <ShieldAlert className="size-5 text-destructive" />{ts('delete.title')}</h2>
        <p className="mb-4 text-sm text-texto-suave">
          Anonimiza os pedidos (mantendo o registro fiscal) e remove conta e
          inscrições. Irreversível; pedidos em andamento bloqueiam a operação.
        </p>
        <form
          className="grid gap-4 md:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            setConfirmContact({
              email: String(data.get('email') ?? ''),
              phone: String(data.get('phone') ?? ''),
            })
          }}
        >
          <div>
            <Label htmlFor="erase-email">{ts('export.email')}</Label>
            <Input id="erase-email" name="email" type="email" placeholder={ts('export.emailPlaceholder')} />
          </div>
          <div>
            <Label htmlFor="erase-phone">{ts('export.phone')}</Label>
            <Input id="erase-phone" name="phone" placeholder="(11) 99999-9999" />
          </div>
          <div className="flex items-end">
            <Button type="submit" variant="destructive">
              <ShieldAlert className="size-4" />{ts('delete.action')}</Button>
          </div>
        </form>
      </section>

      <Modal
        open={confirmContact !== null}
        onClose={() => setConfirmContact(null)}
        title={ts('delete.confirm')}
      >
        <form action={eraseAction} className="space-y-4">
          <input type="hidden" name="email" value={confirmContact?.email ?? ''} />
          <input type="hidden" name="phone" value={confirmContact?.phone ?? ''} />
          <p className="text-sm text-texto-suave">
            Você vai anonimizar e remover os dados de{' '}
            <strong className="text-foreground">
              {confirmContact?.email || confirmContact?.phone}
            </strong>
            . Esta ação não pode ser desfeita.
          </p>
          {eraseState.error && (
            <p role="alert" className="text-sm text-destructive">
              {eraseState.error}
            </p>
          )}
          {eraseState.result && (
            <p role="status" className="text-sm text-green-700">
              Concluído: {eraseState.result.ordersAnonymized} pedido(s)
              anonimizado(s), {eraseState.result.registrationsDeleted}{' '}
              inscrição(ões) removida(s), conta{' '}
              {eraseState.result.accountDeleted ? 'excluída' : 'inexistente'}.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmContact(null)}
            >
              {eraseState.result ? 'Fechar' : 'Cancelar'}
            </Button>
            {!eraseState.result && <EraseSubmit />}
          </div>
        </form>
      </Modal>
    </div>
  )
}
