import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { Flower2 } from 'lucide-react'
import { PasswordRecoveryForm } from '@/components/admin/password-recovery-form'

export const metadata: Metadata = {
  title: 'Recuperar senha',
  robots: { index: false },
}

export default async function PasswordRecoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const tp = await getTranslations('admin.shell.pages')
  const { token } = await searchParams

  return (
    <main className="flex min-h-dvh items-center justify-center bg-secondary px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-sm">
        <Link
          href="/"
          className="flex items-center justify-center gap-2 text-vinho"
        >
          <Flower2 className="size-6" />
          <span className="font-heading text-2xl">{tp('storePanel')}</span>
        </Link>
        <h1 className="mb-6 mt-6 text-center font-heading text-xl text-foreground">
          {token ? 'Nova senha' : 'Recuperar senha'}
        </h1>
        <PasswordRecoveryForm token={token} />
      </div>
    </main>
  )
}
