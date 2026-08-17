# Vendure

## Identidade e stack

- **Nome:** Vendure.
- **Path:** `/home/willian/Projects/open source stack/vendure`.
- **Linguagem:** TypeScript.
- **Framework:** NestJS no core; GraphQL para APIs; TypeORM no modelo persistente.
- **Banco:** camada TypeORM; o driver efetivo é configurado pelo core/instância, não fixado no reconhecimento inicial.
- **Arquitetura aparente:** monorepo Lerna de pacotes, com core extensível por plugins, APIs Shop/Admin, dashboard e servidor de desenvolvimento.

## Entry points

- `packages/core/src/`: core da plataforma.
- `packages/core/src/api/`: módulo API, schema e resolvers.
- `packages/dev-server/`: servidor de desenvolvimento, fixtures e plugins de exemplo.
- `packages/cli/src/`: CLI, incluindo operações de migration.
- `packages/dashboard/`: dashboard/admin frontend.
- `packages/admin-ui/` e `packages/admin-ui-plugin/`: UI administrativa e integração.
- `package.json`: scripts de build, test, e2e, codegen e documentação.

## Diretórios e módulos principais

- `packages/core/src/entity/`: entidades persistentes.
- `packages/core/src/service/`: serviços de domínio.
- `packages/core/src/api/`: GraphQL Shop/Admin, middleware e resolvers.
- `packages/core/src/event-bus/`: eventos e publicação.
- `packages/core/src/job-queue/`, `scheduler/`: processamento assíncrono.
- `packages/core/src/plugin/`: plugins padrão.
- `packages/*-plugin/`: asset server, email, job queue, telemetry, GraphiQL e admin.
- `packages/dashboard/`: frontend administrativo.
- `packages/testing/`, `e2e-common/`: infraestrutura de testes.

## Localização por preocupação

| Preocupação | Localização estrutural |
|---|---|
| Entidades | `packages/core/src/entity/` por entidade (`order`, `product`, `customer`, `payment`, `stock-location`, etc.) |
| Serviços | `packages/core/src/service/services/` e helpers em `packages/core/src/service/helpers/` |
| Workflows | Não há pasta central de workflows de domínio identificada; coordenação aparece em services, state machines, jobs e plugins |
| Testes | `packages/core/src/**/*.spec.ts`, `packages/core/e2e/`, `packages/*/e2e/`, `packages/dashboard/e2e/`, `packages/testing/` |
| Migrations | Operações em `packages/cli/src/commands/migrate/`; suporte em `packages/dev-server/migration.ts` e infraestrutura TypeORM no core |
| Eventos | `packages/core/src/event-bus/`, especialmente `events/` e `event-bus.ts` |
| APIs | `packages/core/src/api/schema/{admin-api,shop-api}`, `packages/core/src/api/resolvers/{admin,shop,entity}`, `packages/core/src/api/api.module.ts` |
| Documentação | `docs/`, `docs/docs/`, `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `packages/*/README.md` quando presentes |

## Partes prioritárias para estudo posterior

1. `packages/core/src/entity/`, especialmente order, product, payment e stock.
2. `packages/core/src/service/services/`.
3. `packages/core/src/api/` para separação Shop/Admin.
4. `packages/core/src/event-bus/`, `job-queue/` e `scheduler/`.
5. `packages/core/src/plugin/`, `packages/dev-server/example-plugins/` e CLI de migrations.
