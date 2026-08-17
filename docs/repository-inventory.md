# Repository inventory

Inventário estrutural inicial dos repositórios disponíveis em `/home/willian/Projects/open source stack`. O levantamento prioriza manifests, diretórios e nomes de arquivos; não é uma análise de regras de negócio.

| Repositório | Linguagem / framework | Banco aparente | Arquitetura aparente | Entrada principal |
|---|---|---|---|---|
| ERPNext | Python + JavaScript; Frappe | MariaDB (documentado no README); abstração Frappe | aplicação modular por domínio, baseada em doctypes e hooks | Bench/Frappe; `erpnext/hooks.py`; módulos em `erpnext/` |
| Medusa | TypeScript/JavaScript; Express + framework Medusa | PostgreSQL via MikroORM; Redis em módulos/providers | monorepo modular com core, módulos, plugins, API e admin | `packages/medusa/src`; CLI em `packages/cli`; API em `packages/medusa/src/api` |
| Saleor | Python + TypeScript/React; Django + Graphene/GraphQL | PostgreSQL via psycopg; Redis/Celery presentes nas dependências | Django apps por domínio, GraphQL headless, tarefas e webhooks | `manage.py`; `saleor/asgi`; `saleor/graphql` |
| Vendure | TypeScript; NestJS/GraphQL/TypeORM | TypeORM; driver/configuração de banco no core | monorepo de pacotes, core extensível por plugins, APIs Shop/Admin | `packages/core/src`; `packages/dev-server`; resolvers em `packages/core/src/api` |

## Convenções de leitura

- “Aparente” significa inferido da estrutura, manifestos e nomes de diretórios.
- “Não identificado no reconhecimento” não significa que o recurso não exista; significa que não foi feita busca profunda.
- Os mapas individuais apontam os diretórios prioritários para agentes posteriores.

## Mapas individuais

- [ERPNext](./repository-map/erpnext.md)
- [Medusa](./repository-map/medusa.md)
- [Saleor](./repository-map/saleor.md)
- [Vendure](./repository-map/vendure.md)

## Escopo observado

Foram inspecionados arquivos de manifesto, README, árvores de diretórios selecionadas e listagens por padrões (`src`, `api`, `models`, `services`, `workflows`, `events`, `tests`, `migrations`, `docs`). Nenhum arquivo dos repositórios-fonte foi alterado.
