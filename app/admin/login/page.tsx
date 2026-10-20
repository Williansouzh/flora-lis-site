import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Flower2 } from 'lucide-react'
import { getCurrentSession } from '@/lib/services/auth.service'
import { LoginForm } from '@/components/admin/login-form'
import { PLATFORM_NAME } from '@/lib/platform-host'
import { APP_DOWNLOAD_URL } from '@/lib/app-download'

export const metadata: Metadata = {
  title: 'Acesso administrativo',
  robots: { index: false },
}

export default async function AdminLoginPage() {
  const session = await getCurrentSession()
  if (session) {
    redirect(session.role === 'superadmin' ? '/admin/plataforma' : '/admin/dashboard')
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-secondary px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-sm">
        <Link href="/" className="flex items-center justify-center gap-2 text-vinho">
          <Flower2 className="size-6" />
          <span className="font-heading text-2xl">{PLATFORM_NAME}</span>
        </Link>
        <h1 className="mt-6 text-center font-heading text-xl text-foreground">
          Área administrativa
        </h1>
        <p className="mb-6 mt-1 text-center text-sm text-muted-foreground">
          Entre com suas credenciais para gerenciar a loja.
        </p>
        <LoginForm />
        <p className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          Gerencie a loja pelo celular:{' '}
          <a href={APP_DOWNLOAD_URL} className="font-medium text-vinho underline-offset-4 hover:underline">
            baixar o app
          </a>
        </p>
      </div>
    </main>
  )
}
