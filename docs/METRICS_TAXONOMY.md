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
| Funil checkout | Ver produto | ❌ | Falta evento client-side (product view). |
| Funil checkout | Adicionar ao carrinho | ❌ | Falta evento client-side (cart store). |
| Funil checkout | Iniciar checkout | ❌ | Falta evento client-side (entrada em `/checkout`). |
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

## O que falta (próximos passos, quando houver coletor/dashboard)

1. Decidir o destino da telemetria (armazenamento temporal + dashboard) — hoje
   Web Vitals e contadores RED são log/local. Sem isso, novos eventos só
   virariam mais logs.
2. Instrumentar os 3 eventos client-side do funil (ver produto, adicionar ao
   carrinho, iniciar checkout) reusando o padrão fire-and-forget do
   `WebVitalsReporter` → um sink `/api/analytics` irmão do `/api/vitals`.
3. Materializar rollups diários por tenant (GMV, conversão, ativação,
   retenção) quando o volume justificar — evita varrer o histórico a cada
   abertura de dashboard.
