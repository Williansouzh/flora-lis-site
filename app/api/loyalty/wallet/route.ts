import { NextResponse } from 'next/server'
import { loyaltyRepository } from '@/lib/repositories'

/**
 * Carteira do cliente para o checkout.
 *
 * Existe como rota do BFF porque o checkout é client component e o token do
 * cliente vive em cookie httpOnly — o browser nunca o toca. Só devolve saldo
 * para quem TEM sessão: um endpoint que aceitasse e-mail seria enumeração de
 * clientes da loja e, com o resgate, gasto do saldo alheio.
 */
export async function GET() {
  const wallet = await loyaltyRepository.me()
  if (!wallet?.enabled || !wallet.participating) {
    return NextResponse.json({ wallet: null })
  }
  return NextResponse.json({
    wallet: {
      cashbackBalance: wallet.account.cashbackBalance,
      minRedemption: wallet.redeemable.cashbackMinRedemption,
      maxPercentOfOrder: wallet.redeemable.maxCashbackPercentOfOrder,
      tierDiscountPercent: wallet.tier.current?.discountPercent ?? 0,
      tierFreeShipping: wallet.tier.current?.freeShipping ?? false,
      tierName: wallet.tier.current?.name ?? null,
    },
  })
}
