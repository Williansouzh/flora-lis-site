'use client'

import dynamic from 'next/dynamic'

/*
 * Carregamento sob demanda: o three.js e a cena só descem quando a página do
 * pedido personalizado é aberta no navegador, nunca no first load da vitrine
 * (ver bundle-budget.json). Enquanto chega, um palco vazio do mesmo tamanho
 * segura o layout.
 */
export const BouquetPreviewLazy = dynamic(
  () => import('./bouquet-preview').then((m) => m.BouquetPreview),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="aspect-[13/14] w-full rounded-3xl"
        style={{
          background:
            'radial-gradient(120% 90% at 50% 28%, #fbf7f0 0%, #f0e7d9 62%, #e4d6c1 100%)',
        }}
      />
    ),
  },
)
