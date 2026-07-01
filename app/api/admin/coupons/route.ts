import { NextResponse } from 'next/server'
import { couponRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function GET(request: Request) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const data = await couponRepository.findAllPaginated(
    Number(searchParams.get('page') ?? '1'),
    Number(searchParams.get('limit') ?? '20'),
  )
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const body = await request.json()
  const coupon = await couponRepository.create(body)
  return NextResponse.json({ coupon }, { status: 201 })
}
