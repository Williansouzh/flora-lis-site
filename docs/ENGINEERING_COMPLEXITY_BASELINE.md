# Baseline de complexidade arquitetural

Atualizado em 2026-08-03. A baseline considera 605 arquivos TypeScript/TSX
de produção do frontend e da API. Testes, declarações geradas, build e
dependências são excluídos. A contagem de decisões é um sinal simples
(`if/for/while/case/catch`, `&&`, `||` e `??`), não uma nota absoluta de
complexidade ciclomática.

## Baseline

- 605 arquivos de produção;
- 1.609 dependências internas resolvidas;
- zero ciclos no grafo;
- 93 arquivos com diretiva `use client`;
- hotspots de churn confirmados pelo histórico: `tenants.controller.ts`,
  `tenants.service.ts`, `checkout-form.tsx` e `appearance-manager.tsx`.

## Hotspots priorizados

| Ordem | Arquivo | Linhas | Decisões | Imports | Motivo |
| ---: | --- | ---: | ---: | ---: | --- |
| 1 | `api/src/modules/tenants/tenants.controller.ts` | 565 | 35 | 25 | tamanho, acoplamento e churn; mistura lifecycle, plano, domínio, plataforma e impersonação |
| 2 | `api/src/modules/tenants/tenants.service.ts` | 524 | 33 | 9 | tamanho e churn; concentra casos de uso e invalidação |
| 3 | `api/src/modules/orders/orders.repository.ts` | 632 | 10 | 7 | maior repository; mistura escrita, consulta, resolução e reconciliação |
| 4 | `components/checkout/checkout-form.tsx` | 578 | 29 | 21 | fluxo C0, client-side, alto acoplamento e churn |
| 5 | `components/admin/onboarding/onboarding-wizard.tsx` | 625 | 48 | 11 | maior densidade de decisões entre componentes grandes |
| 6 | `components/admin/appearance/layout-pickers.tsx` | 862 | 18 | 4 | maior arquivo de UI; múltiplas variantes de apresentação |
| 7 | `components/admin/campaigns-manager.tsx` | 657 | 33 | 12 | estado, formulário e listagem no mesmo boundary |
| 8 | `api/src/modules/finance/finance.service.ts` | 355 | 54 | 10 | maior densidade de decisões da API |

Arquivos de seed e schemas grandes são acompanhados, mas não entram primeiro:
volume declarativo isolado não justifica uma refatoração de risco.

## Estratégia de redução

Cada hotspot será tratado verticalmente, preservando contrato público e com
testes antes da extração. A ordem inicial é:

1. separar controllers de tenant por contexto sem mover política para HTTP;
2. extrair casos de uso de tenant com fronteiras transacionais explícitas;
3. fatiar o repository de pedidos por responsabilidade;
4. reduzir `checkout-form` por hooks/casos de interação já protegidos;
5. decompor onboarding e aparência em containers e componentes de apresentação.

O gate `pnpm architecture:check` impede introdução de ciclos e violações de
camada durante essas extrações. A redução será comparada com esta baseline por
linhas, decisões, imports e quantidade de arquivos client-side.

## Evolução

| Data | Extração | Antes | Depois | Evidência |
| --- | --- | --- | --- | --- |
| 2026-08-02 | Domínios próprios saíram de `tenants.controller.ts` | controller: 565 linhas, 35 decisões, 25 imports | controller: 446 linhas, 31 decisões, 24 imports; boundary de domínio: 159 linhas, 5 decisões, 13 imports | rotas/operationIds OpenAPI preservados; controller extraído com 100% de cobertura |
| 2026-08-03 | Go-live saiu de `tenants.controller.ts` | controller: 446 linhas, 31 decisões, 24 imports | controller: 372 linhas, 28 decisões, 21 imports; boundary de publicação: 97 linhas, 4 decisões, 10 imports | checklist, idempotência e auditoria com 100% de cobertura; contrato OpenAPI semanticamente idêntico |
| 2026-08-03 | Plano de controle saiu de `tenants.controller.ts` | controller: 372 linhas, 28 decisões, 21 imports | controller: 267 linhas; boundary de plataforma: 129 linhas, 7 decisões, 10 imports | 11 testes cobrem paginação, reconciliação, domínio assistido, purge e usuários; gate de 100% |
| 2026-08-03 | Signup saiu de `tenants.controller.ts` | controller: 267 linhas | controller: 171 linhas, 17 decisões, 13 imports; boundary de signup: 102 linhas, 8 decisões, 12 imports | 4 testes cobrem sucesso, compensação, contexto, trial, email e perfil; contrato OpenAPI semanticamente idêntico |
| 2026-08-03 | Analytics saiu de `tenants.service.ts` | service: 524 linhas, 33 decisões, 9 imports | service intermediário: 386 linhas; query boundary: 176 linhas, 9 decisões, 6 imports | 11 testes cobrem paginação, agregações, UTC, referrals, MRR e preços; gate de 100% |
| 2026-08-03 | Resolução/cache saiu de `tenants.service.ts` | service intermediário: 386 linhas, 24 decisões, 10 imports | service: 306 linhas, 9 decisões, 9 imports; host boundary: 95 linhas, 15 decisões, 6 imports | 10 testes cobrem hosts, TTL, misses, cardinalidade e pub/sub; gate de 100% |
| 2026-08-03 | Leitura e inicialização financeira saíram de `orders.repository.ts` | repository: 632 linhas, 10 decisões, 7 imports | repository: 408 linhas, 1 decisão, 7 imports; leitura: 131 linhas; inicialização: 174 linhas | 22 testes cobrem filtros, exportação, tenant scope, leases, retry e reconciliação; gates de 100% |
| 2026-08-03 | Reembolsos e escritas saíram de `orders.repository.ts` | repository intermediário: 408 linhas, 1 decisão, 7 imports | fachada: 254 linhas, zero decisões, 8 imports; reembolso: 149 linhas; escrita: 85 linhas | 16 testes cobrem CAS, leases, reservas, compensação, append-only e legado; gates de 100% |
| 2026-08-03 | Submissão e seções auxiliares saíram de `checkout-form.tsx` | form: 578 linhas, 29 decisões, 21 imports | container: 379 linhas, 11 decisões, 21 imports; apresentação: 186 linhas; hook: 56 linhas; cutoff: 6 linhas | 16 testes novos; cobertura crítica 96,03/82,92/90,32/96,42; bundle por público dentro do budget |
| 2026-08-03 | Dados, entrega e endereço saíram de `checkout-form.tsx` | container intermediário: 379 linhas, 11 decisões, 21 imports | container: 163 linhas; seções centrais: 283 linhas; demais boundaries preservados | 5 testes adicionais (21 no lote); cobertura crítica 95,71/84,90/90/96,03; build e bundle verdes |
| 2026-08-03 | Workflow e etapas saíram de `onboarding-wizard.tsx` | wizard: 624 linhas, 48 decisões, 11 imports | container: 113 linhas, 7 decisões; workflow: 161 linhas; apresentação: 234 linhas; modelo: 51 linhas | 14 testes; boundaries com 86,95% statements e 75,51% branches; falhas parciais e retry cobertos |
| 2026-08-03 | Conteúdo e primitivas saíram de `layout-pickers.tsx` | arquivo visual: 861 linhas, 18 decisões, 4 imports | pickers estruturais: 390 linhas; conteúdo: 160 linhas; primitivas: 53 linhas | 6 testes interagem com todas as famílias; três boundaries com cobertura integral; total distribuído reduzido para 603 linhas |
| 2026-08-03 | Editor, workflow e modelo saíram de `campaigns-manager.tsx` | manager: 656 linhas, 33 decisões, 12 imports | manager: 126 linhas; editor: 233; controles: 59; workflow: 76; modelo: 98 | 15 testes; 98,13% statements e 86,36% branches no domínio; total distribuído reduzido para 592 linhas |
| 2026-08-03 | Consultas e compras saíram de `finance.service.ts` | service: 354 linhas, 54 decisões, 10 imports | fachada/lançamentos: 201 linhas; consultas: 119 linhas; compras: 107 linhas | 12 testes; ambos com 100% statements/functions/lines e >= 79% branches; OpenAPI preservado |
| 2026-08-03 | Usuários e operações privilegiadas saíram de `platform-manager.tsx` | manager: 553 linhas | container: 215 linhas; linha da loja: 74; usuários: 67; modal: 33; fetcher: 3 | 19 testes; extraídos com 96% statements, 91,52% branches e 100% lines; total distribuído reduzido para 392 linhas |
| 2026-08-03 | Identidade/layout e conteúdo/home saíram de `appearance-manager.tsx` | manager após crescimento funcional: 548 linhas | container: 199 linhas; identidade/layout: 88; conteúdo/home: 78 | 6 testes novos; 98,82% branches nos boundaries; total distribuído reduzido para 365 linhas |
| 2026-08-03 | Estado, persistência, operações e pagamentos saíram de `settings-manager.tsx` | manager: 441 linhas | container: 53 linhas; operações: 88; pagamentos: 78; hook: 42; modelo: 62 | 19 testes; domínio com 92,59% statements e 91,66% branches; total distribuído reduzido para 323 linhas |
| 2026-08-03 | Catálogo, mutações, margem e estoque saíram de `products-manager.tsx` e `stock-manager.tsx` | managers: 382 + 295 = 677 linhas | containers: 46 + 19 linhas; boundaries de catálogo: 183; boundaries de estoque: 166; total: 414 | 43 testes; domínio com 95,51% statements e 92,85% branches; custo inválido e falha de delete deixaram de ser silenciosos |
| 2026-08-03 | Templates e transporte saíram de `mail.service.ts` | service: 435 linhas | fachada: 135; transporte: 63; templates transacionais: 86; lifecycle: 66; utilitários: 37; total: 387 | 39 testes no domínio; templates com cobertura integral e transporte 97,87/80/100/100; SMTP/fila/retry e protocolos hostis cobertos |
| 2026-08-03 | Derivações e pipelines saíram de `metrics.service.ts` | service: 354 linhas | fachada: 59; queries de venda: 83; queries de estoque: 47; modelo/contratos: 71; total: 260 | 18 testes; queries/modelo com cobertura integral; refunds, valuation, validade, timezone, lucro, defaults e composição protegidos |
| 2026-08-03 | Primitivas de credenciais saíram de `auth.service.ts` | service: 409 linhas | service: 406; boundary criptográfico: 23 | 7 testes e cobertura integral; entropia, SHA-256, HMAC tenant/user-bound, encoding e protocolo do reset protegidos |

Após as extrações, o inventário do gate contém 656 arquivos, 1.760
dependências internas resolvidas e continua sem ciclos.
