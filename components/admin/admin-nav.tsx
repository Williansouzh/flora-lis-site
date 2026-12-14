'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Building2,
  CalendarDays,
  ExternalLink,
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
  PackageCheck,
  Palette,
  ScrollText,
  Landmark,
  Languages,
  FileWarning,
  PlugZap,
  Gift,
  ContactRound,
  CalendarHeart,
  BadgeDollarSign,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Tag,
  Truck,
  Users,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import { logoutAction } from '@/app/admin/actions'
import type { PlanLimits } from '@/lib/repositories/tenant.repository.api'
import { PLATFORM_NAME } from '@/lib/platform-host'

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
    title: 'daily',
    links: [
      { href: '/admin/dashboard', key: 'dashboard', icon: LayoutDashboard },
      { href: '/admin/pdv', key: 'pdv', icon: Store },
      { href: '/admin/caixa', key: 'caixa', icon: Wallet },
      { href: '/admin/metricas', key: 'metricas', icon: LineChart },
      { href: '/admin/financeiro', key: 'financeiro', icon: BadgeDollarSign },
      { href: '/admin/pedidos', key: 'pedidos', icon: ShoppingBag },
      { href: '/admin/pedidos-personalizados', key: 'pedidosPersonalizados', icon: Sparkles },
      { href: '/admin/produtos', key: 'produtos', icon: Package },
      { href: '/admin/avaliacoes', key: 'avaliacoes', icon: Star },
      { href: '/admin/crm', key: 'crm', icon: ContactRound },
    ],
  },
  {
    title: 'store',
    links: [
      { href: '/admin/aparencia', key: 'aparencia', icon: Palette },
      { href: '/admin/campanhas', key: 'campanhas', icon: Megaphone },
      { href: '/admin/eventos', key: 'eventos', icon: CalendarDays },
      { href: '/admin/comercial', key: 'comercial', icon: CalendarHeart },
      { href: '/admin/cupons', key: 'cupons', icon: Tag },
      { href: '/admin/entregas', key: 'entregas', icon: Truck },
      { href: '/admin/frete', key: 'frete', icon: PackageCheck },
      { href: '/admin/retirada', key: 'retirada', icon: MapPin },
      { href: '/admin/fiscal', key: 'fiscal', icon: Landmark },
      { href: '/admin/integracoes', key: 'integracoes', icon: PlugZap },
    ],
  },
  {
    title: 'account',
    links: [
      { href: '/admin/configuracoes', key: 'configuracoes', icon: Settings },
      { href: '/admin/equipe', key: 'equipe', icon: Users },
      { href: '/admin/auditoria', key: 'auditoria', icon: ScrollText },
      { href: '/admin/plano', key: 'plano', icon: Gem },
      { href: '/admin/indicacoes', key: 'indicacoes', icon: Gift },
      { href: '/admin/app-movel', key: 'app', icon: Smartphone },
      { href: '/admin/ajuda', key: 'ajuda', icon: CircleHelp },
    ],
  },
] as const

/** Ferramentas restritas ao proprietário (master) da loja. */
const MASTER_LINKS = [
  { href: '/admin/privacidade', key: 'privacidade', icon: ShieldCheck },
] as const

/** Gestão do SaaS — visível apenas para o superadmin da plataforma. */
const PLATFORM_GROUP = {
  title: 'platform',
  links: [
    { href: '/admin/plataforma', key: 'plataforma', icon: Building2 },
    { href: '/admin/plataforma/traducoes', key: 'traducoes', icon: Languages },
    { href: '/admin/plataforma/logs', key: 'logs', icon: FileWarning },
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
  title: 'counter',
  links: [
    { href: '/admin/pdv', key: 'pdv', icon: Store },
    { href: '/admin/caixa', key: 'caixa', icon: Wallet },
  ],
} as const

/**
 * Iniciais para a sidebar recolhida: "Flora & Lis" vira "FL". Descarta o que
 * não começa com letra (o "&" viraria uma inicial vazia).
 */
function initialsOf(name: string): string {
  const letters = name
    .split(/\s+/)
    .map((word) => word.trim()[0] ?? '')
    .filter((char) => /\p{L}/u.test(char))
  return letters.slice(0, 2).join('').toUpperCase() || 'V'
}

export function AdminNav({
  userName,
  storeName = PLATFORM_NAME,
  isSuperAdmin = false,
  isMaster = false,
  isCaixa = false,
  collapsed = false,
  planLimits,
  hasStore = false,
}: {
  userName: string
  /**
   * Nome exibido no topo da navegação. É o da LOJA — o painel é o espaço do
   * lojista, e uma marca fixa aqui mostraria a loja errada para todo mundo.
   * Só o superadmin, que não pertence a uma loja, vê o nome da plataforma.
   */
  storeName?: string
  isSuperAdmin?: boolean
  isMaster?: boolean
  isCaixa?: boolean
  collapsed?: boolean
  planLimits?: PlanLimits
  /** A loja existe neste host: mostra o botão que leva à vitrine. */
  hasStore?: boolean
}) {
  const t = useTranslations('admin.nav')
  const pathname = usePathname()

  // "Privacidade (LGPD)" fica no grupo "Conta" e só para o proprietário
  // (master/superadmin) — a API restringe as ações a esse papel.
  const baseGroups = isMaster
    ? GROUPS.map((group) =>
        group.title === 'account'
          ? { ...group, links: [...group.links, ...MASTER_LINKS] }
          : group,
      )
    : GROUPS
  const unfilteredGroups = isCaixa
    ? [CAIXA_GROUP]
    : isSuperAdmin
      // A área de gestão de lojas é o workspace principal do superadmin;
      // mantê-la no topo evita que fique escondida depois de toda a navegação
      // operacional da loja.
      ? [PLATFORM_GROUP, ...baseGroups]
      : baseGroups
  const allowedHref = (href: string) => {
    if (!planLimits || isSuperAdmin) return true
    if (href === '/admin/pdv' || href === '/admin/caixa') return planLimits.allowPdv
    if (href === '/admin/financeiro') return planLimits.allowFinance
    if (href === '/admin/crm') return planLimits.allowCrm
    if (href === '/admin/comercial') return planLimits.allowCommercial
    if (href === '/admin/fiscal') return planLimits.allowFiscal
    if (href === '/admin/frete') return planLimits.allowShipping !== false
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
      aria-label={t('label')}
    >
      <div className={`mb-7 ${collapsed ? 'px-0 text-center' : 'px-3 pr-10 lg:pr-3'}`}>
        <p className="truncate font-sans text-base font-semibold tracking-tight text-foreground">{collapsed ? initialsOf(storeName) : storeName}</p>
        {!collapsed && (
          <p className="text-xs text-texto-suave">{t('subtitle')}</p>
        )}
      </div>

      {hasStore && (
        /*
         * A vitrine vive no mesmo endereço que o painel (`/`). Abre em outra
         * aba para o lojista não perder o lugar no painel.
         */
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'mb-6 flex min-h-11 items-center gap-2 rounded-md border border-primary/40 bg-primary/5 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground',
            collapsed ? 'justify-center px-0' : 'mx-3 px-3',
          )}
        >
          <ExternalLink className="size-4 shrink-0" strokeWidth={1.5} />
          {collapsed ? <span className="sr-only">{t('goToStore')}</span> : t('goToStore')}
        </a>
      )}

      <div className="flex flex-col gap-7">
        {groups.map((group) => (
          <div key={group.title}>
          <h2 className={`mb-2 px-3 text-nano font-semibold uppercase tracking-caps-tight text-muted-foreground ${collapsed ? 'sr-only' : ''}`}>
              {t(`groups.${group.title}`)}
            </h2>
            <ul className="flex flex-col gap-0.5">
              {group.links.map(({ href, key, icon: Icon }) => {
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
                        'flex min-h-11 items-center gap-3 border-l-2 py-2.5 text-sm transition-colors lg:min-h-0 lg:py-2',
                        collapsed ? 'justify-center px-2' : 'pl-3 pr-3',
                        active
                          ? 'border-primary bg-primary/8 font-medium text-primary'
                          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      <Icon
                        className={cn('size-4', active ? 'text-primary' : 'text-muted-foreground')}
                        strokeWidth={1.5}
                      />
                      {!collapsed && t(`links.${key}`)}
                      {collapsed && (
                        <span className="sr-only">{t(`links.${key}`)}</span>
                      )}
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
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-vinho/10 text-nano font-medium text-vinho"
          >
            {initials(userName)}
          </span>
          {!collapsed && <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">
              {userName}
            </span>
            <span className="block text-nano text-texto-suave">
              {t('signedIn')}
            </span>
          </span>}
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className={`flex min-h-11 w-full items-center gap-3 border-l-2 border-transparent py-2.5 text-sm text-texto-suave transition-colors hover:bg-creme hover:text-foreground lg:min-h-0 lg:py-2 ${collapsed ? 'justify-center px-2' : 'pl-3 pr-3'}`}
            aria-label={t('signOut')}
          >
            <LogOut className="size-4" strokeWidth={1.5} />
            {!collapsed && t('signOut')}
          </button>
        </form>
      </div>
    </nav>
  )
}
