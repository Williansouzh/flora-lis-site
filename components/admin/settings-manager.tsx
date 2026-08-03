'use client'

import useSWR from 'swr'
import { LoaderCircle, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { AdminAppSettings } from '@/types/settings'
import { PaymentSettings } from './settings/payment-settings'
import { StoreOperationsSettings } from './settings/store-operations-settings'
import { useSettingsForm } from './settings/use-settings-form'

const fetcher = (url: string) => adminFetch(url).then((response) => response.json())

export function SettingsManager({ initial }: { initial: AdminAppSettings }) {
  const { data, mutate } = useSWR<{ settings: AdminAppSettings }>('/api/admin/settings', fetcher, {
    fallbackData: { settings: initial },
  })
  const settings = data?.settings ?? initial
  const { data: catalog } = useSWR<{ products: { id: string; name: string; stock: number }[] }>(
    '/api/products?onlyActive=true', fetcher,
  )
  const { form, patch, saving, error, success, save } = useSettingsForm(settings, mutate)

  return <div className="space-y-8">
    <header className="flex items-center gap-3">
      <Settings className="size-6 text-bordo" />
      <div><h1 className="font-heading text-3xl text-bordo">Configurações</h1>
        <p className="text-texto-suave">Ajustes gerais da loja.</p></div>
    </header>
    <div className="space-y-6">
      <StoreOperationsSettings settings={settings} form={form} products={catalog?.products} patch={patch} />
      <PaymentSettings settings={settings} form={form} patch={patch} />
      <section className="rounded-xl border border-border bg-background p-6 space-y-4">
        <h2 className="font-heading text-lg text-foreground">Alertas de estoque</h2>
        <div><p className="mb-3 text-sm text-texto-suave">
          Endereços que receberão alertas quando lotes estiverem próximos do vencimento. Separe com vírgula.
        </p>
          <Input aria-label="E-mails para alertas de estoque" value={form.alertEmails}
            onChange={(event) => patch({ alertEmails: event.target.value })}
            placeholder="admin@floraelis.com.br, gerente@floraelis.com.br" />
        </div>
      </section>
      <div className="flex items-center gap-4">
        <Button onClick={() => void save()} disabled={saving}>
          {saving && <LoaderCircle className="size-4 animate-spin" />}Salvar configurações
        </Button>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-green-700">Salvo com sucesso.</p>}
      </div>
    </div>
  </div>
}
