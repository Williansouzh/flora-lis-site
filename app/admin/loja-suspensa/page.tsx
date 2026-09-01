import type { Metadata } from 'next'
import { Flower2, LogOut, ShieldAlert } from 'lucide-react'
import { logoutAction } from '@/app/admin/actions'
import { PLATFORM_NAME } from '@/lib/platform-host'

export const metadata: Metadata = {
  title: 'Loja temporariamente suspensa',
  robots: { index: false },
}

export default function SuspendedStorePage() {
  return (
    <main
      className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#FAFAF8] px-6 py-16 text-center"
      style={{
        backgroundImage:
          'radial-gradient(55% 45% at 18% 12%, rgba(122,46,61,.08), transparent 70%), radial-gradient(45% 42% at 85% 88%, rgba(45,80,22,.06), transparent 70%)',
      }}
    >
      <span aria-hidden className="pointer-events-none absolute select-none font-serif text-[7rem] text-vinho/5 md:text-[12rem]">
        403
      </span>
      <section className="relative flex w-full max-w-lg flex-col items-center">
        <div className="grid size-24 place-items-center rounded-full border border-amber-200 bg-amber-50 text-amber-700 shadow-sm">
          <ShieldAlert className="size-11" strokeWidth={1.5} />
        </div>
        <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
          <span className="size-1.5 rounded-full bg-amber-500" />
          Acesso temporariamente indisponível
        </span>
        <h1 className="mt-5 text-balance font-heading text-3xl text-bordo">
          Esta loja está suspensa
        </h1>
        <p className="mt-3 max-w-md text-pretty text-sm leading-6 text-[#6b5d54]">
          O acesso ao painel e à operação da loja foi pausado pela administração da plataforma.
          Entre em contato com o suporte para verificar a situação da conta.
        </p>
        <div className="mt-8 flex items-center gap-2 text-vinho">
          <Flower2 className="size-5" />
          <span className="font-heading text-lg">{PLATFORM_NAME}</span>
        </div>
        <form action={logoutAction} className="mt-5 w-full max-w-xs">
          <button
            type="submit"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-vinho px-6 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:brightness-110"
          >
            <LogOut className="size-4" />
            Sair e voltar ao login
          </button>
        </form>
        <p className="mt-5 text-xs text-[#8a7b72]">
          Código 403 · Nenhum dado da loja foi removido.
        </p>
      </section>
    </main>
  )
}
