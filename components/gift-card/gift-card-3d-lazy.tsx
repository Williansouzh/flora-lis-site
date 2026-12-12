'use client'

import dynamic from 'next/dynamic'

/**
 * O cartão 3D só baixa quando o cliente liga "incluir cartão" numa loja que
 * tem modelos — a maioria dos checkouts nunca paga esse JS nem a fonte
 * manuscrita. O espaço reservado tem a altura final, então nada pula.
 */
export const GiftCard3DLazy = dynamic(
  () => import('./gift-card-3d').then((mod) => mod.GiftCard3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex w-full justify-center py-2" aria-hidden>
        <div className="aspect-[5/7] w-[min(300px,72vw)] animate-pulse rounded bg-muted" />
      </div>
    ),
  },
)
