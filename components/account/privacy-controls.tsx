'use client'

import { useActionState, useState, useTransition } from 'react'
import { useFormStatus } from 'react-dom'
import { Download, LoaderCircle, ShieldAlert } from 'lucide-react'
import {
  eraseMyAccountAction,
  exportMyDataAction,
  type EraseState,
} from '@/app/(site)/conta/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'

function DeleteSubmit() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="destructive" disabled={pending}>
      {pending && <LoaderCircle className="size-4 animate-spin" />}
      Excluir minha conta
    </Button>
  )
}

/**
 * Controles LGPD do titular: exportar os próprios dados e excluir a conta.
 * A exclusão exige confirmar a senha; a API anonimiza os pedidos (mantendo o
 * registro fiscal) e recusa se houver pedido em andamento.
 */
export function PrivacyControls() {
  const [exporting, startExport] = useTransition()
  const [exportError, setExportError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [eraseState, eraseAction] = useActionState<EraseState, FormData>(
    eraseMyAccountAction,
    {},
  )

  function handleExport() {
    setExportError(null)
    startExport(async () => {
      const result = await exportMyDataAction()
      if (result.error || !result.data) {
        setExportError(result.error ?? 'Não foi possível exportar seus dados.')
        return
      }
      // Download client-side: a Server Action devolveu o JSON já autorizado.
      const blob = new Blob([JSON.stringify(result.data, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `meus-dados-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    })
  }

  return (
    <section className="mt-10">
      <h2 className="font-serif text-xl text-vinho">Privacidade e dados</h2>
      <p className="mt-1 text-sm text-texto-suave">
        Você controla os seus dados nesta loja (LGPD).
      </p>

      <div className="mt-4 space-y-3">
        {/* Exportar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4">
          <div>
            <p className="font-medium text-foreground">Exportar meus dados</p>
            <p className="text-sm text-texto-suave">
              Baixe um arquivo com sua conta, pedidos e inscrições em eventos.
            </p>
            {exportError && (
              <p role="alert" className="mt-1 text-sm text-destructive">
                {exportError}
              </p>
            )}
          </div>
          <Button variant="outline" onClick={handleExport} disabled={exporting}>
            {exporting ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Exportar
          </Button>
        </div>

        {/* Excluir */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-5 py-4">
          <div>
            <p className="font-medium text-foreground">Excluir minha conta</p>
            <p className="text-sm text-texto-suave">
              Remove sua conta e anonimiza seus pedidos. Esta ação é
              irreversível.
            </p>
          </div>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            <ShieldAlert className="size-4" />
            Excluir conta
          </Button>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Excluir minha conta"
      >
        <form action={eraseAction} className="space-y-4">
          <p className="text-sm text-texto-suave">
            Sua conta será removida e seus pedidos serão anonimizados (o
            registro fiscal é mantido por obrigação legal, sem seus dados
            pessoais). Se você tiver um pedido em andamento, conclua ou aguarde
            a entrega antes de excluir.
          </p>
          <div>
            <Label htmlFor="erase-password">Confirme sua senha</Label>
            <Input
              id="erase-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
          </div>
          {eraseState.error && (
            <p role="alert" className="text-sm text-destructive">
              {eraseState.error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
            >
              Cancelar
            </Button>
            <DeleteSubmit />
          </div>
        </form>
      </Modal>
    </section>
  )
}
