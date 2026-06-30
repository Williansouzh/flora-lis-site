import { NextResponse } from 'next/server'
import { couponRepository } from '@/lib/repositories'
import { requireAdminSession } from '@/lib/services/auth.service'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const { id } = await params
  const body = await request.json()
  const coupon = await couponRepository.update(id, body)
  return NextResponse.json({ coupon })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession()
  if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  const { id } = await params
  await couponRepository.remove(id)
  return NextResponse.json({ success: true })
}
