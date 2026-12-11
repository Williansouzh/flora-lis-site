/**
 * Faixa para o DONO olhando a própria loja ainda em rascunho. O gate de go-live
 * esconde a vitrine de quem não é da loja; quem está logado no painel enxerga a
 * vitrine de verdade, com este aviso, para conferir o resultado antes de publicar.
 */
export function DraftPreviewBanner() {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-bordo px-4 py-2 text-center text-xs text-creme"
    >
      <span>
        Prévia: sua loja ainda não foi publicada. Só você, logado no painel, vê
        isto.
      </span>
      <a href="/admin" className="font-medium underline underline-offset-4">
        Ir para o painel e publicar
      </a>
    </div>
  )
}
