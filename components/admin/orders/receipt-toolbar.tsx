'use client'

import { Printer, X } from 'lucide-react'
import { useTranslations } from 'next-intl'

/**
 * Ações do recibo — some na impressão (`print:hidden`). Fica no topo da página
 * de recibo (rota própria, sem o menu do painel) para o lojista imprimir a
 * "notinha" e fechar. Não é documento fiscal (ver o rodapé do recibo).
 */
export function ReceiptToolbar() {
  const t = useTranslations('admin.orders')
  return (
    <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
      <button
        type="button"
        onClick={() => window.close()}
        className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm text-texto-suave hover:border-vinho hover:text-vinho"
      >
        <X className="size-4" /> {t('receipt.close')}
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-2 rounded-lg bg-vinho px-4 py-1.5 text-sm text-creme hover:bg-vinho/90"
      >
        <Printer className="size-4" /> {t('receipt.print')}
      </button>
    </div>
  )
}
