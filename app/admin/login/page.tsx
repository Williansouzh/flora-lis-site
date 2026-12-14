import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowLeft, Flower2 } from 'lucide-react'
import { getCurrentSession } from '@/lib/services/auth.service'
import { LoginForm } from '@/components/admin/login-form'
import { PLATFORM_NAME, isPlatformHost } from '@/lib/platform-host'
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

  // Num endereço de loja, `/` é a vitrine: o link para ela vem explícito, em
  // vez de escondido atrás do nome da plataforma.
  const onStoreHost = !isPlatformHost((await headers()).get('host'))

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-secondary px-4 py-12">
      {onStoreHost && (
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-vinho hover:underline"
        >
          <ArrowLeft className="size-4" strokeWidth={1.5} />
          Ir para a loja
        </Link>
      )}
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-sm">
        <div className="flex items-center justify-center gap-2 text-vinho">
          <Flower2 className="size-6" />
          <span className="font-heading text-2xl">{PLATFORM_NAME}</span>
        </div>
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
