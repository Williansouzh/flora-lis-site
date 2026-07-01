import { NextResponse } from 'next/server'
import { settingsRepository } from '@/lib/repositories'

export const dynamic = 'force-dynamic'

export async function GET() {
  const settings = await settingsRepository.get().catch(() => null)
  return NextResponse.json({ settings })
}
