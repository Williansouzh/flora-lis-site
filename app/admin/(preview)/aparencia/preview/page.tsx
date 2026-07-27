import { notFound } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { eventRepository, productRepository, tenantRepository } from '@/lib/repositories'
import { STORE_NAME } from '@/lib/constants'
import { PreviewCanvas } from '@/components/admin/appearance/preview-canvas'

export const dynamic = 'force-dynamic'

/**
 * Alvo do <iframe> da tela Aparência.
 *
 * Vive fora do grupo `(dashboard)` de propósito: herdar o `AdminShell` colocaria
 * a barra lateral do painel dentro da prévia da loja.
 *
 * O servidor busca os dados REAIS da loja uma única vez (produtos, eventos,
 * nome) e entrega ao `PreviewCanvas`, que é client e re-renderiza os mesmos
 * componentes de `components/home/*` a cada rascunho recebido por postMessage.
 * É o que torna a prévia fiel sem um round-trip por tecla digitada: o que muda
 * é o tema, não os dados.
 */
export default async function AppearancePreviewPage() {
  const session = await getCurrentSession()
  // Sem sessão não há tenant para prever — e a prévia mostra dados da loja.
  if (!session) notFound()

  const [products, events, tenant] = await Promise.all([
    productRepository.findAllForAdmin().catch(() => []),
    eventRepository
      .findAllPaginated({ page: 1, limit: 3 })
      .then((r) => r.events)
      .catch(() => []),
    tenantRepository.me().catch(() => null),
  ])

  return (
    <PreviewCanvas
      storeName={tenant?.name ?? STORE_NAME}
      products={products.filter((p) => p.isActive).slice(0, 8)}
      events={events}
    />
  )
}
