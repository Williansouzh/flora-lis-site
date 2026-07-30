'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { Menu, ShieldAlert, X } from 'lucide-react'
import { AdminNav } from '@/components/admin/admin-nav'
import { logoutAction } from '@/app/admin/actions'

/**
 * Casca responsiva do painel admin: sidebar fixa no desktop e, no mobile, uma
 * top bar com botão de menu que abre um drawer com a mesma navegação.
 */
export function AdminShell({
  userName,
  isSuperAdmin = false,
  isMaster = false,
  isCaixa = false,
  impersonating = false,
  children,
}: {
  userName: string
  isSuperAdmin?: boolean
  isMaster?: boolean
  /** Operador de balcão: menu enxuto (só PDV + Caixa). */
  isCaixa?: boolean
  /** Sessão de suporte (superadmin entrou como a loja) — mostra a faixa. */
  impersonating?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  // Fecha o drawer ao navegar. Derivado do pathname durante o render (o
  // padrão recomendado) em vez de um efeito que chamaria setState em cascata.
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    if (open) setOpen(false)
  }

  // Trava o scroll do body enquanto o drawer está aberto.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <div className="flex min-h-screen bg-creme">
      {/* Sidebar — desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-background p-4 md:flex">
        <AdminNav userName={userName} isSuperAdmin={isSuperAdmin} isMaster={isMaster} isCaixa={isCaixa} />
      </aside>

      {/* Coluna principal (min-w-0 permite que tabelas largas rolem em vez de
          empurrar o layout para fora da viewport). */}
      <div className="flex min-w-0 flex-1 flex-col">
        {impersonating && (
          <div className="flex items-center justify-between gap-3 bg-amber-500 px-4 py-2 text-sm text-amber-950">
            <span className="flex items-center gap-2 font-medium">
              <ShieldAlert className="size-4" />
              Modo suporte: você está navegando como esta loja.
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-md bg-amber-950/10 px-3 py-1 font-medium hover:bg-amber-950/20"
              >
                Sair do modo suporte
              </button>
            </form>
          </div>
        )}
        {/* Top bar — mobile */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background px-4 py-3 md:hidden">
          <p className="font-heading text-lg text-bordo">Flora &amp; Lis</p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Abrir menu"
            aria-expanded={open}
            className="inline-flex size-10 items-center justify-center rounded-lg text-texto-suave transition-colors hover:bg-creme hover:text-foreground"
          >
            <Menu className="size-5" />
          </button>
        </header>

        <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>

      {/* Drawer — mobile */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
          />
          <aside className="absolute left-0 top-0 h-full w-72 max-w-[85%] border-r border-border bg-background p-4 shadow-xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar menu"
              className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-lg text-texto-suave transition-colors hover:bg-creme hover:text-foreground"
            >
              <X className="size-5" />
            </button>
            <AdminNav userName={userName} isSuperAdmin={isSuperAdmin} isMaster={isMaster} isCaixa={isCaixa} />
          </aside>
        </div>
      )}
    </div>
  )
}
