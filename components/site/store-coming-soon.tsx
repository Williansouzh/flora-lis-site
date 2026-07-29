import { Flower2 } from 'lucide-react'

/**
 * Tela pública de uma loja em RASCUNHO (ainda não publicada pelo lojista). O
 * gate de go-live serve isto no lugar da vitrine enquanto `goLiveAt` é null —
 * o cliente vê "em preparação" em vez de uma loja crua (sem produto/pagamento).
 * O painel do lojista continua acessível normalmente para configurar e publicar.
 */
export function StoreComingSoon({ storeName }: { storeName: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-creme px-6 py-24 text-center">
      <span
        aria-hidden
        className="flex size-16 items-center justify-center rounded-full bg-vinho/10 text-vinho"
      >
        <Flower2 className="size-8" />
      </span>
      <div className="space-y-3">
        <p className="text-[0.6875rem] uppercase tracking-[0.2em] text-texto-suave">
          Em preparação
        </p>
        <h1 className="font-heading text-3xl text-bordo sm:text-4xl">
          {storeName}
        </h1>
        <p className="mx-auto max-w-md text-sm text-texto-suave">
          Nossa loja está sendo preparada com muito carinho e estará no ar em
          breve. Volte logo para conferir os arranjos. 🌸
        </p>
      </div>
    </main>
  )
}
