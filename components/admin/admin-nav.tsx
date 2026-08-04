'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Building2,
  CalendarDays,
  CircleHelp,
  Gem,
  LayoutDashboard,
  LineChart,
  Store,
  Wallet,
  LogOut,
  MapPin,
  Megaphone,
  Package,
  Palette,
  ScrollText,
  Landmark,
  PlugZap,
  Gift,
  ContactRound,
  CalendarHeart,
  BadgeDollarSign,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Truck,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { logoutAction } from '@/app/admin/actions'
import type { PlanLimits } from '@/lib/repositories/tenant.repository.api'

/**
 * Navegação agrupada por FREQUÊNCIA DE USO, não por tema.
 *
 * "Dia a dia" é o que o lojista abre toda manhã e fica no topo. "Sua loja" é
 * configuração que se mexe às vezes. "Conta" é o que se toca uma vez por mês.
 * Treze itens numa lista plana obrigam a varrer tudo para achar "Pedidos" —
 * que é justamente o mais usado.
 */
const GROUPS = [
  {
    title: 'Dia a dia',
    links: [
      { href: '/admin/dashboard', label: 'Visão geral', icon: LayoutDashboard },
      { href: '/admin/pdv', label: 'PDV (Balcão)', icon: Store },
      { href: '/admin/caixa', label: 'Caixa', icon: Wallet },
      { href: '/admin/metricas', label: 'Métricas', icon: LineChart },
      { href: '/admin/financeiro', label: 'Financeiro', icon: BadgeDollarSign },
      { href: '/admin/pedidos', label: 'Pedidos', icon: ShoppingBag },
      { href: '/admin/pedidos-personalizados', label: 'Pedidos personalizados', icon: Sparkles },
      { href: '/admin/produtos', label: 'Produtos', icon: Package },
      { href: '/admin/avaliacoes', label: 'Avaliações', icon: Star },
      { href: '/admin/crm', label: 'CRM e lembretes', icon: ContactRound },
    ],
  },
  {
    title: 'Sua loja',
    links: [
      { href: '/admin/aparencia', label: 'Aparência', icon: Palette },
      { href: '/admin/campanhas', label: 'Campanhas', icon: Megaphone },
      { href: '/admin/eventos', label: 'Eventos', icon: CalendarDays },
      { href: '/admin/comercial', label: 'Assinaturas e propostas', icon: CalendarHeart },
      { href: '/admin/cupons', label: 'Cupons', icon: Tag },
      { href: '/admin/entregas', label: 'Zonas de entrega', icon: Truck },
      { href: '/admin/retirada', label: 'Pontos de retirada', icon: MapPin },
      { href: '/admin/fiscal', label: 'Fiscal', icon: Landmark },
      { href: '/admin/integracoes', label: 'Integrações', icon: PlugZap },
    ],
  },
  {
    title: 'Conta',
    links: [
      { href: '/admin/configuracoes', label: 'Configurações', icon: Settings },
      { href: '/admin/equipe', label: 'Equipe', icon: Users },
      { href: '/admin/auditoria', label: 'Auditoria', icon: ScrollText },
      { href: '/admin/plano', label: 'Plano', icon: Gem },
      { href: '/admin/indicacoes', label: 'Indicações', icon: Gift },
      { href: '/admin/ajuda', label: 'Central de ajuda', icon: CircleHelp },
    ],
  },
] as const

/** Ferramentas restritas ao proprietário (master) da loja. */
const MASTER_LINKS = [
  { href: '/admin/privacidade', label: 'Privacidade (LGPD)', icon: ShieldCheck },
] as const

/** Gestão do SaaS — visível apenas para o superadmin da plataforma. */
const PLATFORM_GROUP = {
  title: 'Plataforma',
  links: [
    { href: '/admin/plataforma', label: 'Lojas', icon: Building2 },
  ],
} as const

/** Iniciais para o avatar (até duas letras). */
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

/** Menu enxuto do operador de balcão: só PDV + Caixa. */
const CAIXA_GROUP = {
  title: 'Balcão',
  links: [
    { href: '/admin/pdv', label: 'PDV (Balcão)', icon: Store },
    { href: '/admin/caixa', label: 'Caixa', icon: Wallet },
  ],
} as const

export function AdminNav({
  userName,
  isSuperAdmin = false,
  isMaster = false,
  isCaixa = false,
  collapsed = false,
  planLimits,
}: {
  userName: string
  isSuperAdmin?: boolean
  isMaster?: boolean
  isCaixa?: boolean
  collapsed?: boolean
  planLimits?: PlanLimits
}) {
  const pathname = usePathname()

  // "Privacidade (LGPD)" fica no grupo "Conta" e só para o proprietário
  // (master/superadmin) — a API restringe as ações a esse papel.
  const baseGroups = isMaster
    ? GROUPS.map((group) =>
        group.title === 'Conta'
          ? { ...group, links: [...group.links, ...MASTER_LINKS] }
          : group,
      )
    : GROUPS
  const unfilteredGroups = isCaixa
    ? [CAIXA_GROUP]
    : isSuperAdmin
      ? [...baseGroups, PLATFORM_GROUP]
      : baseGroups
  const allowedHref = (href: string) => {
    if (!planLimits || isSuperAdmin) return true
    if (href === '/admin/pdv' || href === '/admin/caixa') return planLimits.allowPdv
    if (href === '/admin/financeiro') return planLimits.allowFinance
    if (href === '/admin/crm') return planLimits.allowCrm
    if (href === '/admin/comercial') return planLimits.allowCommercial
    if (href === '/admin/fiscal') return planLimits.allowFiscal
    if (href === '/admin/integracoes') return planLimits.allowIntegrations
    return true
  }
  const groups = unfilteredGroups.map((group) => ({
    ...group,
    links: group.links.filter((link) => allowedHref(link.href)),
  }))

  return (
    <nav
      className="flex h-full flex-col overflow-y-auto"
      aria-label="Navegação do painel"
    >
      <div className={`mb-8 ${collapsed ? 'px-0 text-center' : 'px-3'}`}>
        <p className="font-heading text-xl text-bordo">{collapsed ? 'F&L' : 'Flora & Lis'}</p>
        {!collapsed && <p className="text-xs text-texto-suave">Painel administrativo</p>}
      </div>

      <div className="flex flex-col gap-7">
        {groups.map((group) => (
          <div key={group.title}>
            <h2 className={`mb-2 px-3 text-[0.5625rem] font-medium uppercase tracking-[0.25em] text-texto-suave ${collapsed ? 'sr-only' : ''}`}>
              {group.title}
            </h2>
            <ul className="flex flex-col gap-0.5">
              {group.links.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`)
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      /*
                       * Item ativo com barra à esquerda além da cor: quem tem
                       * dificuldade de distinguir tons não fica sem referência
                       * de "onde estou".
                       */
                      className={cn(
                        'flex items-center gap-3 border-l-2 py-2 text-sm transition-colors',
                        collapsed ? 'justify-center px-2' : 'pl-3 pr-3',
                        active
                          ? 'border-vinho bg-vinho/6 font-medium text-bordo'
                          : 'border-transparent text-texto-suave hover:bg-creme hover:text-foreground',
                      )}
                    >
                      <Icon
                        className={cn('size-4', active ? 'text-vinho' : 'text-texto-suave')}
                        strokeWidth={1.5}
                      />
                      {!collapsed && label}
                      {collapsed && <span className="sr-only">{label}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-auto border-t border-border pt-4">
        <div className={`flex items-center gap-3 pb-3 ${collapsed ? 'justify-center px-0' : 'px-3'}`}>
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-vinho/10 text-[0.625rem] font-medium text-vinho"
          >
            {initials(userName)}
          </span>
          {!collapsed && <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">
              {userName}
            </span>
            <span className="block text-[0.625rem] text-texto-suave">
              Conectada
            </span>
          </span>}
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className={`flex w-full items-center gap-3 border-l-2 border-transparent py-2 text-sm text-texto-suave transition-colors hover:bg-creme hover:text-foreground ${collapsed ? 'justify-center px-2' : 'pl-3 pr-3'}`}
            aria-label="Sair"
          >
            <LogOut className="size-4" strokeWidth={1.5} />
            {!collapsed && 'Sair'}
          </button>
        </form>
      </div>
    </nav>
  )
}
