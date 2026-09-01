'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { Menu, PanelLeftClose, PanelLeftOpen, ShieldAlert, X } from 'lucide-react'
import { AdminNav } from '@/components/admin/admin-nav'
import { logoutAction } from '@/app/admin/actions'
import type { PlanLimits } from '@/lib/repositories/tenant.repository.api'

/**
 * Casca responsiva do painel admin: sidebar fixa no desktop e, no mobile, uma
 * top bar com botão de menu que abre um drawer com a mesma navegação.
 */
export function AdminShell({
  userName,
  storeName,
  isSuperAdmin = false,
  isMaster = false,
  isCaixa = false,
  impersonating = false,
  planLimits,
  children,
}: {
  userName: string
  /** Nome da loja no topo da navegação; o da plataforma para o superadmin. */
  storeName: string
  isSuperAdmin?: boolean
  isMaster?: boolean
  /** Operador de balcão: menu enxuto (só PDV + Caixa). */
  isCaixa?: boolean
  /** Sessão de suporte (superadmin entrou como a loja) — mostra a faixa. */
  impersonating?: boolean
  planLimits?: PlanLimits
  children: ReactNode
}) {
  const ts = useTranslations('admin.shell')
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const pathname = usePathname()
  const closeMenuRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCollapsed(window.localStorage.getItem('admin-sidebar-collapsed') === 'true')
    })
    return () => window.cancelAnimationFrame(frame)
  }, [])

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current
      window.localStorage.setItem('admin-sidebar-collapsed', String(next))
      return next
    })
  }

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
    if (open) closeMenuRef.current?.focus()
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <div className="admin-shell flex min-h-screen bg-background">
      {/* Sidebar — desktop */}
      <aside className={`sticky top-0 hidden h-screen shrink-0 border-r border-border bg-card p-3 transition-[width] duration-200 lg:flex ${collapsed ? 'w-20' : 'w-64'}`}>
        <button type="button" onClick={toggleCollapsed} className="absolute right-[-14px] top-5 z-20 grid size-7 place-items-center rounded-full border border-border bg-background text-texto-suave shadow-sm hover:text-foreground" aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'} title={collapsed ? 'Expandir menu' : 'Recolher menu'}>
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
        <AdminNav userName={userName} storeName={storeName} isSuperAdmin={isSuperAdmin} isMaster={isMaster} isCaixa={isCaixa} collapsed={collapsed} planLimits={planLimits} />
      </aside>

      {/* Coluna principal (min-w-0 permite que tabelas largas rolem em vez de
          empurrar o layout para fora da viewport). */}
      <div className="flex min-w-0 flex-1 flex-col">
        {impersonating && (
          <div className="flex items-center justify-between gap-3 bg-amber-500 px-4 py-2 text-sm text-amber-950">
            <span className="flex items-center gap-2 font-medium">
              <ShieldAlert className="size-4" />{ts('impersonating')}</span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-md bg-amber-950/10 px-3 py-1 font-medium hover:bg-amber-950/20"
              >{ts('exitImpersonation')}</button>
            </form>
          </div>
        )}
        {/* Top bar — mobile */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card px-4 py-3 lg:hidden">
          <p className="font-heading text-lg text-bordo">{storeName}</p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={ts('openMenu')}
            aria-expanded={open}
            className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Menu className="size-5" />
          </button>
        </header>

        <main className="admin-main min-w-0 flex-1 px-4 py-5 md:px-8 md:py-7">{children}</main>
      </div>

      {/* Drawer — mobile */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label={ts('closeMenu')}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
          />
          <aside role="dialog" aria-modal="true" aria-label={ts('openMenu')} className="absolute left-0 top-0 h-full w-72 max-w-[88vw] border-r border-border bg-card p-4 shadow-xl">
            <button
              type="button"
              ref={closeMenuRef}
              onClick={() => setOpen(false)}
              aria-label={ts('closeMenu')}
              className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-lg text-texto-suave transition-colors hover:bg-creme hover:text-foreground"
            >
              <X className="size-5" />
            </button>
            <AdminNav userName={userName} storeName={storeName} isSuperAdmin={isSuperAdmin} isMaster={isMaster} isCaixa={isCaixa} planLimits={planLimits} />
          </aside>
        </div>
      )}
    </div>
  )
}
