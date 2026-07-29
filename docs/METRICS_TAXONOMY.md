# Taxonomia de métricas de produto

Atualizado em 2026-07-24.

A auditoria aponta analytics de produto fraco: sem eventos explícitos de
aquisição, ativação, funil de checkout, conversão de trial, churn ou coorte.
Este documento define a **taxonomia tenant-safe** e mapeia, para cada sinal,
onde ele já existe no código e o que falta instrumentar. Construir uma pipeline
de eventos + dashboard próprios antes de decidir coletor/armazenamento seria a
"premature packaging complexity" que a própria auditoria desaconselha — então o
escopo aqui é a taxonomia + o que já é mensurável, não um datastore especulativo.

## Regras (valem para todo evento)

- **Sem PII no payload:** nunca nome, e-mail, telefone, endereço ou id de
  cliente. Tenant é derivado do host; rota é normalizada (sem query, sem ids).
- **Tenant-safe:** todo evento carrega o tenant (host) e nunca cruza lojas.
- **Idempotência/dedup** quando o evento vier de retry (ex.: pedido usa
  `idempotencyKey`; ledger usa `sourceKey`).
- Métricas de negócio agregam por dia/tenant, não por evento individual — o
  objetivo é tendência, não rastreamento de indivíduo.

## Funil e eventos

| Estágio | Evento | Já existe? | Fonte / lacuna |
|---|---|---|---|
| Aquisição | Visita à vitrine | Parcial | `@vercel/analytics` (só com consentimento) + Web Vitals por rota (`/api/vitals`). Sem breakdown por origem. |
| Aquisição | Cadastro de loja (signup) | ✅ | `POST /tenants/signup` cria tenant + trial. Contável por `createdAt`. |
| Ativação | Onboarding concluído | ✅ | `tenant.onboardingCompleted` (booleano no schema). |
| Ativação | Primeiro produto publicado | ✅ (derivável) | `products.countAll()` por tenant. |
| Ativação | Primeira venda | ✅ (derivável) | Primeiro `order.created` do tenant (outbox/auditoria). |
| Funil checkout | Ver produto | ✅ | `view_product` → `POST /metrics/funnel/track` → agregado diário `funneldaily`. |
| Funil checkout | Adicionar ao carrinho | ✅ | `add_to_cart` (botão de adicionar) → `funneldaily`. |
| Funil checkout | Iniciar checkout | ✅ | `begin_checkout` (montagem de `/checkout`) → `funneldaily`. |
| Funil checkout | Pedido criado (GMV) | ✅ | `order.created` (outbox + `total`). GMV = soma de `total`. |
| Funil checkout | Checkout falhou | ✅ | `order.payment_initialization_failed` / `payment_fallback` (auditoria + `OperationalMetricsService`). |
| Retenção | Pedido recorrente | ✅ (derivável) | Pedidos por `customerId` ao longo do tempo. |
| Retenção/Receita | Trial → pago | ✅ (derivável) | `plan`/`trialEndsAt`/`planActivatedAt` no tenant. |
| Churn involuntário | Inadimplência/graça | ✅ | `pastDueSince` + `dunningNoticesSent` (dunning já implementado). |
| Desempenho | Core Web Vitals | ✅ | `/api/vitals` (LCP/INP/CLS/FCP/TTFB por rota, self-hosted RUM). |

## Medição de uso (para packaging futuro)

O plano pro tem uso ilimitado desacoplado de custo. Dimensões já mensuráveis
hoje, que sustentam limites de fair-use quando houver dados de willingness-to-pay:

- **Armazenamento:** quota por tenant já calculada (`saveImage` soma o prefixo
  `uploads/<id>/`; teto configurável, default 250 MB).
- **Pedidos/mês:** ✅ **medido** — `ordersThisMonth` por loja e total da
  plataforma em `/admin/plataforma` (superadmin) e no `usage` de `/tenants/me`.
  Base para um futuro fair-use por pedidos/mês. Ver `PACKAGING_ROADMAP.md`.
- **Produtos:** `products.countAll()` por tenant (já exibido em `/tenants/me`).
- **Domínios próprios:** exclusivo do pro (`customDomain` verificado).
- **E-mails/notificações:** contável pela outbox (etapas de e-mail concluídas).

## Funil de conversão (implementado)

Os 3 eventos client-side foram instrumentados e um dashboard os cruza com os
pedidos reais:

- **Coletor:** `trackFunnel()` (`lib/analytics/funnel.ts`) dispara `sendBeacon`
  fire-and-forget → `POST /api/metrics/track` (BFF) → `POST /metrics/funnel/track`
  (API). Anônimo/agregado — sem consentimento, igual aos Web Vitals.
- **Armazenamento:** coleção `funneldaily` (`FunnelDaily`), um doc por
  **tenant+dia+evento** incrementado com `$inc` (upsert atômico). Nunca guarda
  evento individual — "tendência, não rastreamento de indivíduo".
- **Dashboard:** `/admin/metricas` (`GET /metrics/funnel?days=`) mostra o funil
  visita → carrinho → checkout → **pedido** (este vindo de `orders`, a fonte de
  verdade do GMV), conversão ponta-a-ponta e receita do período.

### O que ainda falta (quando o volume justificar)

1. Materializar rollups diários dos demais sinais (ativação, retenção, coorte)
   por tenant — evita varrer o histórico a cada abertura de dashboard.
2. Breakdown por origem de aquisição (hoje só volume total do funil).
3. Unificar Web Vitals (hoje só log) no mesmo armazenamento temporal.
