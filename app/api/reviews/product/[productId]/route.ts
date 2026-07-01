import { NextResponse } from 'next/server'
import { apiFetch } from '@/lib/api/client'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  const { productId } = await params
  const data = await apiFetch<{ reviews: unknown[]; average: number; count: number }>(
    `/reviews/product/${productId}`,
  ).catch(() => ({ reviews: [], average: 0, count: 0 }))
  return NextResponse.json(data)
}
