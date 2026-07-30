import Link from 'next/link'
import { Wallet } from 'lucide-react'
import { cashSessionRepository } from '@/lib/repositories'
import { PdvTerminal } from '@/components/admin/pdv/pdv-terminal'

export const dynamic = 'force-dynamic'

export default async function PdvPage() {
  const caixa = await cashSessionRepository.current().catch(() => null)
  const caixaOpen = caixa?.status === 'open'

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-heading text-3xl text-bordo">PDV — Balcão</h1>
        <p className="text-texto-suave">
          Venda presencial: adicione os produtos, receba (dinheiro, Pix ou cartão) e
          imprima o recibo. A venda baixa o estoque na hora.
        </p>
      </header>

      <Link
        href="/admin/caixa"
        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
          caixaOpen
            ? 'border-green-200 bg-green-50 text-green-800 hover:border-green-300'
            : 'border-dourado/40 bg-dourado/5 text-bordo hover:border-dourado'
        }`}
      >
        <Wallet className="size-4 shrink-0" />
        {caixaOpen ? (
          <span>
            Caixa <strong>aberto</strong> — as vendas em dinheiro entram na conferência.
          </span>
        ) : (
          <span>
            Nenhum caixa aberto — <strong>abra o caixa</strong> para conferir o dinheiro do turno.
          </span>
        )}
      </Link>

      <PdvTerminal />
    </div>
  )
}
