'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import {
  Building2,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  Store,
  Wallet,
  X,
} from 'lucide-react'
import { AdminNav } from '@/components/admin/admin-nav'
import { logoutAction } from '@/app/admin/actions'
import { cn } from '@/lib/utils'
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
  hasStore = false,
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
  /** Há uma loja neste host (o superadmin da plataforma não tem). */
  hasStore?: boolean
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

  // Trava o scroll do body enquanto o drawer está aberto e fecha com Escape.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (!open) return () => {
      document.body.style.overflow = ''
    }
    closeMenuRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [open])

  const allowPdv = !planLimits || isSuperAdmin || planLimits.allowPdv
  const showBottomNav = pathname !== '/admin/pdv'

  const quickLinks = isCaixa
    ? [
        { href: '/admin/pdv', label: 'PDV', icon: Store },
        { href: '/admin/caixa', label: 'Caixa', icon: Wallet },
      ]
    : isSuperAdmin
      ? [
          { href: '/admin/dashboard', label: 'Início', icon: LayoutDashboard },
          { href: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList },
          { href: '/admin/plataforma', label: 'Plataforma', icon: Building2 },
        ]
      : allowPdv
        ? [
            { href: '/admin/dashboard', label: 'Início', icon: LayoutDashboard },
            { href: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList },
            { href: '/admin/pdv', label: 'PDV', icon: Store },
            { href: '/admin/caixa', label: 'Caixa', icon: Wallet },
          ]
        : [
            { href: '/admin/dashboard', label: 'Início', icon: LayoutDashboard },
            { href: '/admin/pedidos', label: 'Pedidos', icon: ClipboardList },
            { href: '/admin/produtos', label: 'Produtos', icon: Package },
          ]

  return (
    <div className="admin-shell flex min-h-dvh bg-background">
      {/* Sidebar — desktop */}
      <aside className={`sticky top-0 hidden h-dvh shrink-0 border-r border-border bg-card p-3 transition-[width] duration-200 lg:flex ${collapsed ? 'w-20' : 'w-64'}`}>
        <button type="button" onClick={toggleCollapsed} className="absolute right-[-14px] top-5 z-20 grid size-7 place-items-center rounded-full border border-border bg-background text-texto-suave shadow-sm hover:text-foreground" aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'} title={collapsed ? 'Expandir menu' : 'Recolher menu'}>
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
        <AdminNav userName={userName} storeName={storeName} isSuperAdmin={isSuperAdmin} isMaster={isMaster} isCaixa={isCaixa} collapsed={collapsed} planLimits={planLimits} hasStore={hasStore} />
      </aside>

      {/* Coluna principal (min-w-0 permite que tabelas largas rolem em vez de
          empurrar o layout para fora da viewport). */}
      <div className="flex min-w-0 flex-1 flex-col">
        {impersonating && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-2 text-sm text-amber-950">
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <ShieldAlert className="size-4 shrink-0" />
              <span className="truncate">{ts('impersonating')}</span>
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="min-h-11 rounded-md bg-amber-950/10 px-3 py-1.5 font-medium hover:bg-amber-950/20"
              >{ts('exitImpersonation')}</button>
            </form>
          </div>
        )}
        {/* Top bar — mobile e tablet (< lg) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 lg:hidden">
          <p className="min-w-0 flex-1 truncate font-heading text-lg text-bordo">{storeName}</p>
          {hasStore && (
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-primary/40 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              <ExternalLink className="size-4" strokeWidth={1.5} />
              {ts('goToStore')}
            </a>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={ts('openMenu')}
            aria-expanded={open}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Menu className="size-5" />
          </button>
        </header>

        <main className={cn('admin-main min-w-0 flex-1 px-4 py-5 md:px-8 md:py-7', showBottomNav && 'pb-24 lg:pb-7')}>
          {children}
        </main>
      </div>

      {/* Bottom navigation — mobile e tablet (< lg) */}
      {showBottomNav && (
        <nav
          aria-label={ts('quickAccess')}
          className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-border bg-card px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden"
        >
          {quickLinks.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-micro font-medium transition-colors',
                  active ? 'bg-primary/8 text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2 : 1.5} />
                <span className="truncate">{label}</span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={ts('openMenu')}
            aria-expanded={open}
            className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-micro font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Menu className="size-5" strokeWidth={1.5} />
            <span>{ts('menu')}</span>
          </button>
        </nav>
      )}

      {/* Drawer — mobile e tablet (< lg) */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={ts('closeMenu')}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-foreground/40"
          />
          <aside role="dialog" aria-modal="true" aria-label={ts('openMenu')} className="absolute left-0 top-0 h-full w-72 max-w-[88vw] overscroll-contain border-r border-border bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl">
            <button
              type="button"
              ref={closeMenuRef}
              onClick={() => setOpen(false)}
              aria-label={ts('closeMenu')}
              className="absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-lg text-texto-suave transition-colors hover:bg-creme hover:text-foreground"
            >
              <X className="size-5" />
            </button>
            <AdminNav userName={userName} storeName={storeName} isSuperAdmin={isSuperAdmin} isMaster={isMaster} isCaixa={isCaixa} planLimits={planLimits} hasStore={hasStore} />
          </aside>
        </div>
      )}
    </div>
  )
}
