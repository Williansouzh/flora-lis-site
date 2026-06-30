import { NextResponse } from 'next/server'
import { couponRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function GET() {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const coupons = await couponRepository.findAll()
  return NextResponse.json({ coupons })
}

export async function POST(request: Request) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const body = await request.json()
  const coupon = await couponRepository.create(body)
  return NextResponse.json({ coupon }, { status: 201 })
}
