import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import type { PlatformTenant } from '@/lib/repositories/tenant.repository.api'

export function DeleteTenantModal({ tenant, onClose, onConfirm }: {
  tenant: PlatformTenant; onClose: () => void; onConfirm: () => Promise<void>
}) {
  const t = useTranslations('admin.platform')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const matches = typed.trim() === tenant.slug
  return <Modal open onClose={onClose} title="{t('delete.title')}">
    <div className="space-y-4">
      <p className="text-sm text-texto-suave">{t('deleteWarning')}<strong className="text-foreground">todos</strong> os dados
        de <strong className="text-foreground">{tenant.name}</strong> — pedidos, produtos, clientes, usuários e imagens.
        A ação é irreversível e não pode ser desfeita.</p>
      <div><Label htmlFor="confirm-slug">{t('deleteType')}<code className="text-bordo">{tenant.slug}</code> para confirmar</Label>
        <Input id="confirm-slug" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoFocus />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>{t('delete.cancel')}</Button>
        <Button type="button" variant="destructive" disabled={!matches || busy} onClick={() => {
          setBusy(true); void onConfirm().finally(() => setBusy(false))
        }}>
          {busy && <LoaderCircle className="size-4 animate-spin" />} Excluir definitivamente
        </Button>
      </div>
    </div>
  </Modal>
}
