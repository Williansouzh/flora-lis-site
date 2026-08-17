# Saleor

## Identidade e stack

- **Nome:** Saleor.
- **Path:** `/home/willian/Projects/open source stack/saleor`.
- **Linguagem:** Python no backend; TypeScript/React nos componentes e templates frontend presentes no repositório.
- **Framework:** Django + Graphene/GraphQL; ASGI/Uvicorn e Celery aparecem na configuração/dependências.
- **Banco:** PostgreSQL via `psycopg`; Redis e Celery fazem parte da infraestrutura de tarefas/cache.
- **Arquitetura aparente:** Django apps por bounded context, API headless GraphQL organizada por domínio, tasks assíncronas, webhooks e plugins.

## Entry points

- `manage.py`: entrada administrativa Django.
- `saleor/asgi/`: entrada ASGI.
- `saleor/graphql/`: schemas, mutations, resolvers e tipos GraphQL.
- `saleor/<app>/`: módulos Django de domínio.
- `conftest.py`: configuração de testes.
- `templates/` e `saleor/static/`: recursos web.

## Diretórios e módulos principais

- `saleor/account/`, `auth/`, `permission/`: identidade e acesso.
- `saleor/product/`, `attribute/`, `collection`/estruturas relacionadas: catálogo.
- `saleor/checkout/`, `order/`, `payment/`: compra e pós-compra.
- `saleor/channel/`, `warehouse/`, `shipping/`, `tax/`: contexto comercial, estoque e logística.
- `saleor/discount/`, `giftcard/`, `invoice/`: incentivos e documentos.
- `saleor/app/`, `webhook/`, `plugins/`: extensibilidade e integração.
- `saleor/graphql/`: exposição API por domínio.

## Localização por preocupação

| Preocupação | Localização estrutural |
|---|---|
| Entidades | `saleor/<app>/models.py` ou `saleor/<app>/models/` |
| Serviços | Arquivos `services.py`, subdiretórios `services/` e funções de domínio dentro dos apps |
| Workflows | Não foi identificado um diretório central de workflows; coordenação aparece distribuída entre mutations, services, tasks e módulos de domínio |
| Testes | `saleor/<app>/tests/`, `saleor/graphql/**/tests/`, `saleor/tests/`, `saleor/tests/e2e/` |
| Migrations | `saleor/<app>/migrations/` por app; também `saleor/tests/migrations/` |
| Eventos | `saleor/<app>/events.py`, `saleor/webhook/event_types.py`, `saleor/**/webhooks/` e modelos de eventos |
| APIs | `saleor/graphql/<domínio>/schema.py`, `saleor/graphql/**/mutations`, `saleor/graphql/**/queries`; GraphQL central em `saleor/graphql/core/schema.py` |
| Documentação | `README.md`, `docs/`, `SECURITY.md`, `CONTRIBUTING.md`, `AGENTS.md`, `deployment/` e `.github/` |

## Partes prioritárias para estudo posterior

1. `saleor/graphql/core/schema.py` e schemas por domínio.
2. `saleor/checkout/`, `order/` e `payment/`.
3. `saleor/channel/`, `warehouse/`, `shipping/` e `tax/`.
4. `saleor/webhook/` e `saleor/app/`.
5. Migrations e testes dos apps correspondentes aos módulos acima.
