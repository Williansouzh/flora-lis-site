# Medusa

## Identidade e stack

- **Nome:** Medusa.
- **Path:** `/home/willian/Projects/open source stack/medusa`.
- **Linguagem:** TypeScript/JavaScript.
- **Framework:** framework Medusa sobre Express; SDKs e ferramentas próprias no monorepo.
- **Banco:** PostgreSQL aparece nos pacotes de MikroORM e providers; Redis aparece para cache, event bus, locking e workflow engine.
- **Arquitetura aparente:** monorepo com `packages/core`, módulos independentes, plugins, admin, CLI, SDKs, workflows e API HTTP.

## Entry points

- `packages/medusa/src/`: pacote runtime principal.
- `packages/medusa/src/api/`: rotas HTTP Admin/Store.
- `packages/core/framework/src/`: framework e infraestrutura.
- `packages/core/core-flows/src/`: workflows fornecidos pelo core.
- `packages/cli/`: CLI e scaffolding.
- `packages/admin/`: admin dashboard e SDKs.
- `integration-tests/`: testes de integração do monorepo.

## Diretórios e módulos principais

- `packages/modules/`: módulos de domínio e infraestrutura: cart, customer, order, product, inventory, payment, fulfillment, pricing, promotion, region, sales-channel, tax, notification, search, store, user e outros.
- `packages/core/`: framework, orchestration, query, types, modules SDK, workflow SDK e core flows.
- `packages/plugins/`: plugins como loyalty e draft-order.
- `packages/medusa/src/api/`: superfície HTTP.
- `packages/admin/`: interface administrativa.
- `packages/design-system/`: componentes de UI.
- `packages/cli/`: comandos e geração.
- `packages/medusa-test-utils/`: utilitários de teste.

## Localização por preocupação

| Preocupação | Localização estrutural |
|---|---|
| Entidades | Primariamente `packages/modules/*/src/models`/estruturas de módulo; abstrações DML/MikroORM em `packages/core/utils/src/dml` e `packages/core/framework` |
| Serviços | `packages/modules/*/src/services` e contratos em `packages/core/types/src/*/service.ts` |
| Workflows | `packages/core/core-flows/src/**/workflows`, `packages/core/workflows-sdk/src` e `packages/core/orchestration/src` |
| Testes | `packages/*/src/**/__tests__`, `packages/modules/*/integration-tests`, `packages/core/**/integration-tests`, `integration-tests/` |
| Migrations | Migrations dos módulos e scripts em `packages/core/framework/src/migrations`, `packages/core/utils/src/migrations` e `packages/deps` |
| Eventos | `packages/core/utils/src/*/events.ts`, `packages/core/types/src/event-bus`, módulos `event-bus-local`/`event-bus-redis`, e steps comuns de emissão |
| APIs | `packages/medusa/src/api/admin`, `packages/medusa/src/api/store`; tipos/SDK em `packages/core/types` e `packages/core/js-sdk` |
| Documentação | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `www/apps/docs`, `www/packages/docs-*`, `CLAUDE.md`, `memory/` e `thoughts/` |

## Partes prioritárias para estudo posterior

1. `packages/medusa/src/api/` para a composição HTTP.
2. `packages/core/core-flows/src/` para workflows e seus contratos.
3. `packages/modules/order`, `cart`, `inventory`, `payment` e `fulfillment`.
4. `packages/core/framework/src/` e `packages/core/orchestration/src/`.
5. `packages/core/utils/src/dml`, migrations e event bus.
