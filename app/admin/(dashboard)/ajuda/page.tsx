import Link from 'next/link'
import { BookOpen, ExternalLink, LifeBuoy, Search } from 'lucide-react'

const guides = [
  {
    title: 'Primeiros passos',
    description: 'Conclua identidade, produtos, pagamento e publique sua vitrine.',
    href: '/admin/dashboard',
    topics: ['checklist', 'publicar', 'onboarding'],
  },
  {
    title: 'Produtos e estoque',
    description: 'Cadastre SKU, código de barras, lotes, custos e tributação.',
    href: '/admin/produtos',
    topics: ['produto', 'estoque', 'barcode', 'fiscal'],
  },
  {
    title: 'PDV e caixa',
    description: 'Abra o turno, venda com leitor, divida pagamentos e imprima o ticket.',
    href: '/admin/pdv',
    topics: ['pdv', 'caixa', 'impressora', 'venda'],
  },
  {
    title: 'Fiscal e contador',
    description: 'Configure homologação, certificado, NFC-e/NF-e e exporte XML.',
    href: '/admin/fiscal',
    topics: ['nota', 'nfce', 'nfe', 'xml'],
  },
  {
    title: 'Relatórios',
    description: 'Acompanhe ticket médio, margem, canais e formas de pagamento.',
    href: '/admin/metricas',
    topics: ['métrica', 'relatório', 'ticket', 'margem'],
  },
  {
    title: 'Aparência e conversão',
    description: 'Aplique templates, organize a home e destaque seus campeões de venda.',
    href: '/admin/aparencia',
    topics: ['tema', 'template', 'conversão'],
  },
]

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <span className="eyebrow text-vinho">Sucesso do cliente</span>
        <h1 className="mt-2 font-heading text-3xl text-bordo">Central de ajuda</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-texto-suave">
          Guias contextuais para colocar a loja no ar e operar sem depender de treinamento.
        </p>
      </header>

      <label className="relative block">
        <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-texto-suave" />
        <input
          type="search"
          placeholder="Busque por produto, fiscal, PDV, relatórios…"
          className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 outline-none focus:ring-2 focus:ring-vinho/20"
        />
      </label>

      <div className="grid gap-4 md:grid-cols-2">
        {guides.map((guide) => (
          <Link key={guide.title} href={guide.href} className="group rounded-xl border border-border bg-background p-5 transition hover:border-vinho/40 hover:shadow-sm">
            <BookOpen className="size-5 text-vinho" />
            <h2 className="mt-3 font-semibold text-bordo">{guide.title}</h2>
            <p className="mt-1 text-sm leading-6 text-texto-suave">{guide.description}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-vinho">
              Abrir recurso <ExternalLink className="size-3" />
            </span>
            <span className="sr-only">{guide.topics.join(' ')}</span>
          </Link>
        ))}
      </div>

      <section className="rounded-xl bg-creme p-6">
        <LifeBuoy className="size-6 text-vinho" />
        <h2 className="mt-3 font-semibold text-bordo">Ainda precisa de ajuda?</h2>
        <p className="mt-1 text-sm text-texto-suave">
          Envie o identificador da loja e do pedido ao suporte. Clientes Pro têm atendimento prioritário conforme o SLA comercial.
        </p>
      </section>
    </div>
  )
}
