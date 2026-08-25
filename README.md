# Flora & Lis

Plataforma SaaS multi-tenant para floriculturas, com vitrine pública, catálogo,
carrinho, checkout, eventos e um painel administrativo para operação da loja.

O frontend/BFF usa **Next.js 16 (App Router)**, **React 19**, **TypeScript**,
**Tailwind CSS v4** e **Zustand**. A API usa **NestJS 11**, **MongoDB/Mongoose**
e autenticação JWT. Consulte também [ARCHITECTURE.md](ARCHITECTURE.md),
[api/README.md](api/README.md) e o [runbook de produção](docs/RUNBOOK.md).

## Funcionalidades

- Vitrine, catálogo, carrinho, checkout, Pix, WhatsApp e acompanhamento de pedidos.
- Produtos, estoque por lotes, FEFO, perdas, custo, margem e ledger de movimentos.
- Pedidos, PDV, caixa, entregas, pontos de retirada, cupons e avaliações.
- Eventos e inscrições com controle atômico de capacidade.
- CRM, campanhas, equipe, auditoria, métricas e personalização da vitrine.
- Financeiro, fiscal, integrações e exportação de relatórios.
- Plataforma multi-tenant, domínios por loja, planos e administração do SaaS.
- Upload de imagens com normalização WebP e armazenamento S3/CDN em produção.
- Sentry, CSP, health checks, OpenAPI e testes unitários/E2E.

## Pré-requisitos

- Node.js 22+
- pnpm via Corepack
- Docker e Docker Compose para o MongoDB local

```bash
corepack enable
```

## Desenvolvimento local

O Next.js depende da API NestJS; por isso, execute MongoDB, API e frontend.
Os valores de `AUTH_SECRET` nos dois arquivos de ambiente devem ser idênticos e
ter pelo menos 32 caracteres.

### 1. MongoDB

Na raiz do repositório, suba o MongoDB em replica set. Isso permite que o
checkout use o mesmo caminho transacional de produção:

```bash
docker compose up -d mongo
```

### 2. API

Em um terminal:

```bash
cd api
cp .env.example .env
pnpm install
```

Em `api/.env`, ajuste pelo menos:

```dotenv
MONGODB_URI=mongodb://localhost:27017/flora-lis?replicaSet=rs0
AUTH_SECRET=use-o-mesmo-segredo-forte-no-front-e-na-api
SEED_ADMIN_EMAIL=admin@example.test
SEED_ADMIN_PASSWORD=uma-senha-local-segura
```

Depois execute:

```bash
pnpm seed
pnpm start:dev
```

A API fica disponível em:

- API v1: <http://localhost:4000/api/v1>
- Swagger: <http://localhost:4000/api/docs>
- OpenAPI: <http://localhost:4000/api/openapi/v1.json>
- Health: <http://localhost:4000/api/v1/health>

### 3. Frontend

Em outro terminal, na raiz:

```bash
cp .env.example .env.local
pnpm install
pnpm dev
```

Confirme em `.env.local`:

```dotenv
API_URL=http://localhost:4000/api/v1
AUTH_SECRET=use-o-mesmo-segredo-forte-no-front-e-na-api
```

Dois endereços, porque são dois produtos:

| Endereço | O que é |
| --- | --- |
| <http://localhost:3000> | Site da **plataforma** (o SaaS: preços, cadastro) |
| <http://flora-lis.localhost:3000> | **Vitrine** da loja padrão |
| <http://localhost:3000/admin/login> | Painel (funciona nos dois hosts) |

Toda loja tem slug e mora num subdomínio — em produção
`{slug}.{PLATFORM_DOMAIN}`, em desenvolvimento `{slug}.localhost`, que resolve
para o loopback sozinho (nada a acrescentar no `/etc/hosts`). A raiz nunca é
uma loja.

> O script `dev` sobe o Next com `-H ::` de propósito. O resolvedor do sistema
> manda `*.localhost` para `::1` — e só para `::1`, enquanto o `localhost`
> pelado vai para `127.0.0.1`. Sem escutar nas duas famílias, todo host de loja
> devolve `ERR_CONNECTION_REFUSED` no navegador.

### Dados de demonstração

O seed cria o admin definido por `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`,
além dos seguintes clientes:

| E-mail | Senha |
| --- | --- |
| `ana.demo@floraelis.com.br` | `cliente123` |
| `bruno.demo@floraelis.com.br` | `cliente123` |
| `camila.demo@floraelis.com.br` | `cliente123` |
| `daniel.demo@floraelis.com.br` | `cliente123` |

O seed apaga e recria dados de demonstração. Em produção, ele é bloqueado sem
`ALLOW_PRODUCTION_SEED=true`, um e-mail não-demo e uma senha não-demo com pelo
menos 16 caracteres.

## Stack completa com Docker

O `docker-compose.yml` da raiz constrói MongoDB, API e frontend. Embora seja um
Compose local, os containers da aplicação rodam com `NODE_ENV=production`.
Consequentemente, o frontend só inicia com um bucket e uma URL HTTPS de CDN:

```dotenv
S3_BUCKET=nome-do-bucket
S3_REGION=us-east-1
S3_BASE_URL=https://cdn.exemplo.com
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
```

Com essas variáveis configuradas no `.env` da raiz:

```bash
docker compose up --build -d
```

Para executar intencionalmente o seed nesse Compose, forneça credenciais fortes:

```bash
docker compose --profile seed run --rm \
  -e ALLOW_PRODUCTION_SEED=true \
  -e SEED_ADMIN_EMAIL=admin@sua-loja.com \
  -e SEED_ADMIN_PASSWORD='uma-senha-forte-com-16-ou-mais' \
  seed
```

Serviços expostos pelo Compose local:

- Plataforma: <http://localhost:3000>
- Vitrine da loja padrão: <http://flora-lis.localhost:3000>
- API: <http://localhost:4000/api/v1>
- Swagger: <http://localhost:4000/api/docs>

Para encerrar, use `docker compose down`. A opção `docker compose down -v`
também remove os volumes e apaga os dados locais do MongoDB e uploads.

Produção usa imagens construídas pelo CI, Nginx/TLS, backups e configurações
adicionais descritas em [docs/RUNBOOK.md](docs/RUNBOOK.md) e
`docker-compose.prod.yml`.

## Variáveis de ambiente

Use `.env.example` para o frontend/Compose e `api/.env.example` para a API.

| Variável | Contexto | Descrição |
| --- | --- | --- |
| `API_URL` | Frontend | URL server-side da API NestJS. |
| `AUTH_SECRET` | Frontend e API | Segredo JWT compartilhado; mínimo de 32 caracteres. |
| `MONGODB_URI` | API | URI do MongoDB; use replica set para transações. |
| `SETTINGS_ENCRYPTION_KEY` | API/produção | Chave Base64 de 32 bytes para cifrar credenciais armazenadas. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Frontend | Número internacional do WhatsApp, somente dígitos. |
| `NEXT_PUBLIC_PIX_KEY` | Frontend | Fallback de desenvolvimento; em operação, o Pix é configurado por loja. |
| `S3_BUCKET`, `S3_BASE_URL` | Produção | Armazenamento e URL HTTPS pública das imagens. |
| `PLATFORM_DOMAIN` | Frontend e API | Domínio-base usado para resolver as lojas. |
| `DEFAULT_TENANT_SLUG` | Frontend e API | Loja padrão em desenvolvimento. |
| `CSP_MODE` | Frontend | Política CSP: `report-only`, `enforce` ou `off`. |
| `SENTRY_DSN` | API/servidor | Monitoramento server-side. |
| `NEXT_PUBLIC_SENTRY_DSN` | Frontend | Monitoramento no navegador. |
| `SMTP_*` | API | Envio de e-mail e 2FA; opcional em desenvolvimento. |
| `REDIS_URL` | API | Filas e invalidação entre múltiplas réplicas; opcional. |
| `ANTHROPIC_API_KEY` | API | Geração opcional de textos no onboarding. |

Os exemplos contêm as demais variáveis de billing, domínio, fiscal, upload,
proxy, expiração de JWT e observabilidade.

## Arquitetura

```text
app/                         # Next.js: páginas, BFF e Server Actions
  (site)/                    # vitrine e conta do cliente
  (plataforma)/              # site comercial do SaaS
  admin/                     # login, onboarding e painel administrativo
  api/                       # Route Handlers do BFF
api/                         # NestJS, MongoDB, regras de negócio e OpenAPI
  src/modules/               # módulos de domínio da API
components/                  # componentes por área funcional
lib/
  api/                       # cliente e contrato gerado da API
  repositories/              # interfaces e implementações HTTP (*.api.ts)
  services/                  # sessão, Pix, WhatsApp e serviços do frontend
  validations/               # validações Zod do frontend/BFF
store/                       # estado Zustand do carrinho
types/                       # tipos de domínio do frontend
proxy.ts                     # sessão, proteção de rotas e resolução por host
```

As páginas e Route Handlers dependem das interfaces em
`lib/repositories/types.ts`. O composition root em `lib/repositories/index.ts`
instancia implementações que chamam a API NestJS via HTTP. O browser conversa
com Route Handlers e Server Actions; cookies JWT `httpOnly` são encaminhados à
API somente no servidor.

A validação ocorre nas duas fronteiras: Zod no frontend/BFF e DTOs com
`class-validator` na API. O contrato OpenAPI versionado gera os tipos consumidos
pelo frontend.

## Fluxos principais

- **Compra:** produto → carrinho → checkout → BFF → `POST /api/v1/orders`.
  A API recalcula preços e executa pedido, estoque e ledger em transação.
- **Eventos:** lista → detalhe → inscrição via
  `POST /api/v1/events/:id/registrations`, com controle atômico de vagas.
- **Admin:** autenticação JWT em cookie `httpOnly`, RBAC e operações encaminhadas
  pelo BFF para a API.
- **Multi-tenant:** host, subdomínio ou domínio próprio determina o tenant; a API
  mantém consultas e configurações isoladas por loja.

## Segurança

- JWT HS256 compartilhado entre Next.js e NestJS, com cookie `httpOnly`,
  `sameSite=lax` e `secure` em produção.
- Senhas protegidas com bcrypt e 2FA administrativo configurável.
- Guards de autenticação/papéis, rate limiting, Helmet, CORS e proxy confiável
  com allowlist explícita.
- DTOs/ValidationPipe na API e Zod nas fronteiras do BFF.
- Revalidação de preço e operações de estoque transacionais no servidor.
- Credenciais de integrações cifradas em repouso.
- Uploads validados por conteúdo, reencodados em WebP e sem metadados.

## Scripts do frontend

| Comando | Ação |
| --- | --- |
| `pnpm dev` | Inicia o Next.js em desenvolvimento. |
| `pnpm build` | Gera o build de produção. |
| `pnpm start` | Inicia um build local do Next.js. |
| `pnpm lint` | Executa ESLint com zero warnings. |
| `pnpm typecheck` | Verifica os tipos sem emitir arquivos. |
| `pnpm api:types:generate` | Regenera tipos a partir do OpenAPI. |
| `pnpm api:types:check` | Verifica se os tipos da API estão atualizados. |
| `pnpm budget:check` | Verifica o orçamento dos bundles. |
| `pnpm test:e2e:web` | Executa testes Playwright do frontend. |
| `pnpm test:e2e:web:ui` | Abre a interface do Playwright. |
| `pnpm test:e2e:stack` | Executa o fluxo E2E com a stack isolada. |

## Scripts da API

Execute estes comandos dentro de `api/`:

| Comando | Ação |
| --- | --- |
| `pnpm start:dev` | Inicia a API com watch. |
| `pnpm build` / `pnpm start:prod` | Build e execução de produção. |
| `pnpm seed` | Recria os dados de demonstração. |
| `pnpm migrate` / `pnpm migrate:status` | Executa ou consulta migrações. |
| `pnpm test` | Executa testes unitários. |
| `pnpm test:e2e` | Executa testes E2E da API. |
| `pnpm openapi:generate` | Atualiza o contrato OpenAPI versionado. |
| `pnpm openapi:check` | Verifica se o contrato está atualizado. |
| `pnpm lint` | Executa o ESLint da API. |
