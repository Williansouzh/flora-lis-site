import { Circle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ButtonContent } from '@/components/ui/button-loader'
import { cn } from '@/lib/utils'
import type { ButtonLoaderStyle } from '@/types/loading'

/**
 * Barra de salvar sempre à mão: fixa no rodapé no celular, grudada no topo do
 * conteúdo no desktop.
 *
 * A tela de Aparência é longa — com o botão só no fim, quem mexe nas cores
 * (que ficam no começo) precisa rolar tudo para salvar, e no meio do caminho
 * esquece que havia mexido. Daí também o indicador de alterações não salvas.
 */
export function SaveBar({
  dirty,
  saving,
  onSave,
  buttonLoaderStyle,
}: {
  dirty: boolean
  saving: boolean
  onSave: () => void
  /** Estilo escolhido pela loja — o painel usa o próprio loader da loja. */
  buttonLoaderStyle?: ButtonLoaderStyle
}) {
  const ta = useTranslations('admin.appearance')
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur',
        'lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-0 lg:z-40 lg:-mx-8 lg:border-b lg:border-t-0 lg:px-8',
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <p
          className="flex items-center gap-2 text-xs text-texto-suave"
          role="status"
        >
          {dirty ? (
            <>
              <Circle
                className="size-2 shrink-0 fill-amber-500 text-amber-500"
                aria-hidden
              />{ta('saveBar.unsaved')}</>
          ) : (
            <>
              <Circle
                className="size-2 shrink-0 fill-green-600 text-green-600"
                aria-hidden
              />{ta('saveBar.saved')}</>
          )}
        </p>

        <Button onClick={onSave} disabled={saving || !dirty}>
          <ButtonContent
            loading={saving}
            style={buttonLoaderStyle}
            pendingLabel="Salvando aparência…"
          >{ta('saveBar.save')}</ButtonContent>
        </Button>
      </div>
    </div>
  )
}
