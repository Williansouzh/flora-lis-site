import { Loader } from '@/components/ui/loader'
import { loaderText, loadingValue } from '@/types/loading'
import type { StoreTheme } from '@/types/settings'

/**
 * Espera entre páginas da vitrine.
 *
 * É o `fallback` de um `<Suspense>` no layout, e não um overlay controlado por
 * estado. Três consequências, todas boas:
 *
 * - **Zero JavaScript.** Nenhum listener de rota, nenhum timer, nada no bundle
 *   da vitrine — que tem orçamento próprio e é o que move Core Web Vitals.
 * - **O cabeçalho e o rodapé continuam na tela.** Trocar só o miolo é menos
 *   violento que cobrir a viewport inteira, e mantém a navegação ao alcance.
 * - **Sem piscar em conexão rápida.** O bloco nasce transparente e só revela
 *   depois de `--loader-delay` (150ms, em `globals.css`). A navegação que
 *   termina antes disso troca o conteúdo com o loader ainda invisível — o
 *   mesmo efeito da "duração mínima" pedida, sem um único setTimeout.
 *
 * Fica no layout (e não num `loading.tsx`) porque o `fallback` precisa das
 * configurações da loja, e `loading.tsx` não pode ser assíncrono.
 */
export function PageLoader({ theme }: { theme?: StoreTheme }) {
  return (
    <div className="page-loader">
      <Loader
        style={loadingValue(theme, 'loaderStyle')}
        label={loaderText(theme)}
        ariaLabel="Carregando a página"
      />
    </div>
  )
}
