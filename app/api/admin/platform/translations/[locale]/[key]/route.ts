import { NextResponse } from 'next/server'
import { apiFetch } from '@/lib/api/client'
import { withSuperAdminSession } from '@/lib/api/route-helpers'

/** Remove a tradução; o baseline em arquivo volta a valer. */
export const DELETE = withSuperAdminSession<{ locale: string; key: string }>(
  async ({ context }) => {
    const { locale, key } = await context.params
    await apiFetch(
      `/i18n/overrides/${encodeURIComponent(locale)}/${encodeURIComponent(key)}`,
      { method: 'DELETE', auth: 'admin' },
    )
    return new NextResponse(null, { status: 204 })
  },
)
