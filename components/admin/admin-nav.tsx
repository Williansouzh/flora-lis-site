'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Building2,
  CalendarDays,
  Gem,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Palette,
  ScrollText,
  Settings,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { logoutAction } from '@/app/admin/actions'

const LINKS = [
  { href: '/admin/dashboard', label: 'Visão geral', icon: LayoutDashboard },
  { href: '/admin/produtos', label: 'Produtos', icon: Package },
  { href: '/admin/eventos', label: 'Eventos', icon: CalendarDays },
  { href: '/admin/pedidos', label: 'Pedidos', icon: ShoppingBag },
  { href: '/admin/retirada', label: 'Pontos de retirada', icon: MapPin },
  { href: '/admin/entregas', label: 'Zonas de entrega', icon: Truck },
  { href: '/admin/cupons', label: 'Cupons', icon: Tag },
  { href: '/admin/avaliacoes', label: 'Avaliações', icon: Star },
  { href: '/admin/aparencia', label: 'Aparência', icon: Palette },
  { href: '/admin/equipe', label: 'Equipe', icon: Users },
  { href: '/admin/auditoria', label: 'Auditoria', icon: ScrollText },
  { href: '/admin/configuracoes', label: 'Configurações', icon: Settings },
  { href: '/admin/plano', label: 'Plano', icon: Gem },
]

/** Gestão do SaaS — visível apenas para o superadmin da plataforma. */
const PLATFORM_LINK = {
  href: '/admin/plataforma',
  label: 'Plataforma',
  icon: Building2,
}

export function AdminNav({
  userName,
  isSuperAdmin = false,
}: {
  userName: string
  isSuperAdmin?: boolean
}) {
  const pathname = usePathname()
  const links = isSuperAdmin ? [...LINKS, PLATFORM_LINK] : LINKS

  return (
    <nav className="flex h-full flex-col gap-1" aria-label="Navegação do painel">
      <div className="mb-6 px-3">
        <p className="font-heading text-xl text-bordo">Flora &amp; Lis</p>
        <p className="text-sm text-texto-suave">Painel administrativo</p>
      </div>

      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              active
                ? 'bg-rosa-suave text-bordo'
                : 'text-texto-suave hover:bg-creme hover:text-foreground',
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        )
      })}

      <div className="mt-auto border-t border-border pt-4">
        <p className="px-3 pb-2 text-xs text-texto-suave">
          Conectada como <span className="font-medium">{userName}</span>
        </p>
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-texto-suave transition-colors hover:bg-creme hover:text-foreground"
          >
            <LogOut className="size-4" />
            Sair
          </button>
        </form>
      </div>
    </nav>
  )
}
