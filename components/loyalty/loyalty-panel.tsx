import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import type { BrandTone } from '@/types/brand-tone'
import type { LoyaltyWallet } from '@/types/loyalty'
import { CustomerGarden } from './customer-garden'
import { LoyaltyBadge } from './loyalty-badge'

/**
 * A carteira do cliente na área da conta.
 *
 * Duas decisões que valem mais que o layout:
 *
 * 1. **Adesão explícita.** Enquanto o cliente não aceita, o painel mostra o
 *    convite e nada mais — nem saldo, nem jardim. O programa registra
 *    histórico de OCASIÃO (inclusive luto), e isso é dado pessoal sensível:
 *    participar precisa ser um ato, não uma consequência de ter comprado.
 *
 * 2. **O jardim depende do tom da loja.** No tom `sobrio` — floricultura que
 *    atende funerais — o jardim e a gamificação somem, e sobram o saldo e o
 *    benefício. "Você desbloqueou uma nova flor" para quem acabou de enterrar
 *    alguém é o tipo de detalhe que custa o cliente para sempre.
 */
export function LoyaltyPanel({
  wallet,
  brandTone,
  optInAction,
}: {
  wallet: LoyaltyWallet
  brandTone: BrandTone | ''
  optInAction: () => Promise<void>
}) {
  const gamified = brandTone !== 'sobrio' && brandTone !== 'corporativo'

  if (!wallet.participating) {
    return (
      <section aria-labelledby="fidelidade-heading" className="mt-10">
        <h2 id="fidelidade-heading" className="font-serif text-xl text-vinho">
          {gamified ? 'Jardim do cliente' : 'Programa de benefícios'}
        </h2>
        <div className="mt-4 rounded-xl border border-border bg-card px-5 py-6">
          <p className="text-sm text-texto-suave">
            Participando, cada compra devolve parte do valor como saldo para a
            próxima, e suas avaliações viram pontos.
            {gamified
              ? ' Você também acompanha seu jardim de flores.'
              : ''}
          </p>
          <p className="mt-2 text-xs text-texto-suave">
            Para isso, guardamos seu histórico de compras e as ocasiões que você
            informar. Pode sair quando quiser — e o saldo é zerado na saída.
          </p>
          <form action={optInAction} className="mt-4">
            <Button type="submit" size="sm">
              <Sparkles className="size-4" />
              Quero participar
            </Button>
          </form>
        </div>
      </section>
    )
  }

  const { account, redeemable, expiring } = wallet
  const canRedeem = account.cashbackBalance >= redeemable.cashbackMinRedemption

  return (
    <section aria-labelledby="fidelidade-heading" className="mt-10">
      <h2 id="fidelidade-heading" className="font-serif text-xl text-vinho">
        {gamified ? 'Jardim do cliente' : 'Programa de benefícios'}
      </h2>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <p className="text-sm text-texto-suave">Saldo para usar</p>
          <p className="mt-1 font-serif text-2xl text-bordo">
            {formatCurrency(account.cashbackBalance)}
          </p>
          <p className="mt-1 text-xs text-texto-suave">
            {canRedeem
              ? `Use até ${redeemable.maxCashbackPercentOfOrder}% do valor no checkout.`
              : `A partir de ${formatCurrency(redeemable.cashbackMinRedemption)} você já pode usar.`}
          </p>
          {expiring.cashback && (
            <p className="mt-2 text-xs text-[color-mix(in_srgb,var(--dourado)_55%,black)]">
              {formatCurrency(expiring.cashback.amount)} vence em{' '}
              {formatDate(expiring.cashback.expiresAt)}.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <p className="text-sm text-texto-suave">Pontos</p>
          <p className="mt-1 font-serif text-2xl text-bordo">
            {account.pointsBalance.toLocaleString('pt-BR')}
          </p>
          <p className="mt-1 text-xs text-texto-suave">
            Equivalem a{' '}
            {formatCurrency(account.pointsBalance * redeemable.pointCentsValue)}{' '}
            a partir de {redeemable.pointsMinRedemption.toLocaleString('pt-BR')} pontos.
          </p>
        </div>
      </div>

      <div className="mt-3">
        <LoyaltyBadge wallet={wallet} />
      </div>

      {gamified && <CustomerGarden wallet={wallet} />}
    </section>
  )
}
