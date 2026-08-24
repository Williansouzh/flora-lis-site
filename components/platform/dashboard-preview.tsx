import { Bell, LayoutDashboard, Package, ShoppingBag, Tag } from 'lucide-react'
import { useTranslations } from 'next-intl'

/**
 * Representação do painel real da plataforma, desenhada em HTML/CSS.
 *
 * Não é uma imagem: acompanha o tema, fica nítida em qualquer densidade de
 * tela, não pesa no LCP e não vira captura desatualizada assim que o painel
 * mudar. Os rótulos e a estrutura são os do `/admin` de verdade — mostrar uma
 * interface que não existe seria vender o que não se entrega.
 *
 * Os números são ilustrativos e o bloco é `aria-hidden`: é ornamento de
 * apresentação, e leitor de tela lendo "R$ 1.240" daria a entender que é dado
 * de uma loja real.
 */
/*
 * Rótulos e status vêm dos MESMOS catálogos do painel e dos pedidos: é a
 * garantia de que a prévia mostra o produto que existe. Nomes e buquês
 * continuam fixos — são dados fictícios, e nome de produto não se traduz.
 */
const NAV = [
  { icon: LayoutDashboard, key: 'dashboard', active: true },
  { icon: Package, key: 'produtos' },
  { icon: ShoppingBag, key: 'pedidos' },
  { icon: Tag, key: 'cupons' },
] as const

const ORDERS = [
  {
    name: 'Ana Beatriz',
    item: 'Buquê Aurora',
    status: 'em_preparo',
    tone: 'bg-dourado',
  },
  {
    name: 'Carlos M.',
    item: 'Coroa Serena',
    status: 'em_entrega',
    tone: 'bg-vinho',
  },
  {
    name: 'Juliana R.',
    item: 'Caixa Encanto',
    status: 'entregue',
    tone: 'bg-musgo',
  },
] as const

export function DashboardPreview() {
  const tn = useTranslations('admin.nav.links')
  const ts = useTranslations('orders.status')
  return (
    <div
      aria-hidden
      className="pointer-events-none select-none border border-border bg-background shadow-[0_24px_80px_-24px_rgb(12_12_12_/_0.25)]"
    >
      {/* Barra da janela */}
      <div className="flex items-center gap-1.5 border-b border-border bg-secondary px-4 py-3">
        <span className="size-2 rounded-full bg-pedra/40" />
        <span className="size-2 rounded-full bg-pedra/40" />
        <span className="size-2 rounded-full bg-pedra/40" />
        <span className="ml-3 text-[0.5rem] uppercase tracking-[0.2em] text-pedra">
          painel da sua loja
        </span>
      </div>

      <div className="grid grid-cols-[auto_1fr]">
        <nav className="flex flex-col gap-1 border-r border-border p-3">
          {NAV.map(({ icon: Icon, ...item }) => (
            <span
              key={item.key}
              className={`flex items-center gap-2 px-2 py-1.5 text-[0.5625rem] ${
                'active' in item && item.active
                  ? 'bg-vinho text-primary-foreground'
                  : 'text-texto-suave'
              }`}
            >
              <Icon className="size-3" strokeWidth={1.5} />
              <span className="hidden sm:inline">{tn(item.key)}</span>
            </span>
          ))}
        </nav>

        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[0.5rem] uppercase tracking-[0.2em] text-pedra">
                Faturamento hoje
              </p>
              <p className="font-heading text-2xl text-texto">R$ 1.240</p>
            </div>
            <Bell className="size-3.5 text-dourado" strokeWidth={1.5} />
          </div>

          {/* Gráfico decorativo — barras com alturas fixas. */}
          <div className="flex h-12 items-end gap-1">
            {[40, 65, 35, 80, 55, 95, 70].map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className="flex-1 bg-vinho/25 last:bg-vinho"
              />
            ))}
          </div>

          <ul className="flex flex-col gap-2 border-t border-border pt-3">
            {ORDERS.map((o) => (
              <li key={o.name} className="flex items-center gap-2">
                <span className={`size-1.5 shrink-0 rounded-full ${o.tone}`} />
                <span className="truncate text-[0.5625rem] text-texto">
                  {o.name}
                </span>
                <span className="truncate text-[0.5625rem] text-pedra">
                  {o.item}
                </span>
                <span className="ml-auto shrink-0 text-[0.5rem] uppercase tracking-[0.15em] text-texto-suave">
                  {ts(o.status)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
