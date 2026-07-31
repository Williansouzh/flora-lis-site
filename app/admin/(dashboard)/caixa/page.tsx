import { cashSessionRepository, tenantRepository } from '@/lib/repositories'
import { CaixaPanel } from '@/components/admin/caixa/caixa-panel'
import { PlanUpgradeRequired } from '@/components/admin/plan-upgrade-required'

export const dynamic = 'force-dynamic'

export default async function CaixaPage() {
  const access = await tenantRepository.me()
  if (!access.limits.allowPdv) return <PlanUpgradeRequired feature="PDV e caixa" plan={access.planLabel} />
  const [current, closed] = await Promise.all([
    cashSessionRepository.current().catch(() => null),
    cashSessionRepository.listClosed(1, 10).then((r) => r.items).catch(() => []),
  ])

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-heading text-3xl text-bordo">Caixa</h1>
        <p className="text-texto-suave">
          Abra o caixa com o fundo de troco, registre sangrias e suprimentos e
          feche conferindo o dinheiro da gaveta.
        </p>
      </header>
      <CaixaPanel initial={current} closed={closed} />
    </div>
  )
}
