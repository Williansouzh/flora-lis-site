# Flora & Lis — API (NestJS + MongoDB)

Backend da floricultura **Flora & Lis**. Fornece autenticação (admin e cliente),
catálogo de produtos, eventos/workshops com inscrição e pedidos (checkout com
recálculo de preço no servidor). Construído com **NestJS 11**, **MongoDB
(Mongoose)**, **JWT**, **class-validator** e **Swagger**.

> Faz par com o frontend Next.js na raiz do repositório. Os tokens são assinados
> com o **mesmo `AUTH_SECRET`** (HS256), então o middleware do Next valida as
> sessões emitidas por esta API sem configuração extra.

## Início rápido

Requer **pnpm** (via Corepack: `corepack enable`).

```bash
cp .env.example .env          # ajuste AUTH_SECRET (>= 32 chars) e MONGODB_URI
pnpm install
docker compose up -d mongo    # ou use um MongoDB já existente
pnpm seed                     # popula catálogo, pedidos demo, clientes e o admin
pnpm start:dev
```

- API: `http://localhost:4000/api/v1`
- Swagger: `http://localhost:4000/api/docs`
- OpenAPI JSON: `http://localhost:4000/api/openapi/v1.json`
- Health: `http://localhost:4000/api/v1/health`

### Subir tudo com Docker

```bash
AUTH_SECRET="$(openssl rand -base64 32)" docker compose up --build
```

## Arquitetura

```
src/
  config/                 # env validado no boot (Joi) + configuração tipada
  common/                 # guards, decorators, filtro de exceção, helpers
  modules/
    auth/                 # login admin/cliente, registro, estratégia JWT
    users/                # usuários do painel (admin)
    customers/            # clientes (login OPCIONAL para pedidos)
    products/             # catálogo (controller → service → repository → model)
    events/               # eventos + inscrições (registrations)
    orders/               # checkout: recálculo de preço + baixa atômica de estoque
    health/               # /health (status do Mongo)
    database/             # conexão Mongoose
  database/seed.ts        # seed idempotente
test/                     # e2e com mongodb-memory-server
```

Cada módulo segue **Controller → Service → Repository → Model**, isolando o
Mongoose do domínio (mesma filosofia de Repository Pattern do frontend).

## Segurança

- **JWT (HS256)** com `@nestjs/jwt` + Passport; segredo compartilhado com o front.
- **bcrypt** para senhas (admin e cliente).
- **Guards globais**: `JwtAuthGuard` (respeita `@Public()`) → `RolesGuard`
  (`@Roles('master','gerente','customer')`) → `ThrottlerGuard`.
- **Auth opcional no checkout**: `OptionalJwtAuthGuard` vincula o pedido ao
  cliente se houver token; senão, segue como convidado.
- **helmet**, **CORS** restrito à origem do front, **rate limit** (mais rígido
  em `/auth/*` e `POST /orders`).
- **ValidationPipe** global com `whitelist + forbidNonWhitelisted` (rejeita
  campos desconhecidos) e conversão de tipos.
- **Privacidade do pedido**: `_id` do Mongo (não-enumerável) + `accessToken`
  exigido na leitura pública da página de sucesso.

## Endpoints principais

| Método | Rota | Acesso |
| --- | --- | --- |
| POST | `/api/v1/auth/admin/login` | público |
| POST | `/api/v1/auth/register` · `/api/v1/auth/login` | público (cliente) |
| GET | `/api/v1/auth/me` | autenticado |
| GET | `/api/v1/products` · `/api/v1/products/:slug` | público |
| POST/PUT/DELETE | `/api/v1/products/:id` | admin |
| GET | `/api/v1/events` · `/api/v1/events/:slug` | público |
| POST/PUT/DELETE | `/api/v1/events/:id` | admin |
| POST | `/api/v1/events/:id/registrations` | público (rate-limited) |
| GET | `/api/v1/events/:id/registrations` | admin |
| POST | `/api/v1/orders` | público / cliente (login opcional) |
| GET | `/api/v1/orders` | admin |
| GET | `/api/v1/orders/me` | cliente |
| GET | `/api/v1/orders/:id?token=` | token público, dono ou admin |
| PATCH | `/api/v1/orders/:id/status` | admin |

## Scripts

| Comando | Ação |
| --- | --- |
| `pnpm start:dev` | Dev com watch |
| `pnpm build` / `pnpm start:prod` | Build e execução de produção |
| `pnpm seed` | Popula o banco (idempotente) |
| `pnpm test` | Testes unitários |
| `pnpm test:e2e` | Testes e2e (MongoDB em memória) |
| `pnpm openapi:generate` | Atualiza `openapi/v1.json` |
| `pnpm openapi:check` | Falha se o contrato versionado estiver desatualizado |
| `pnpm lint` | ESLint |

### Dados de demonstração

O seed recria um catálogo maior com pedidos e clientes de teste para facilitar
validação do dashboard, da área administrativa e das consultas por cliente.

- Admin: `admin@floraelis.com.br` / `flora2026`
- Clientes demo: `ana.demo@floraelis.com.br`, `bruno.demo@floraelis.com.br`,
  `camila.demo@floraelis.com.br`, `daniel.demo@floraelis.com.br`
- Senha dos clientes demo: `cliente123`

## Regras de negócio garantidas por testes

- Preço do pedido **recalculado no servidor** (cliente não envia preço).
- **Baixa de estoque atômica** (`$inc` condicional) com rollback em falha.
- Pedido sem estoque → **409**; payload inválido → **400/422**.
- Inscrição em evento **atômica** (sem estourar a capacidade).
- Rotas de escrita exigem token de admin (**401** sem token).
- Pedido de cliente logado fica vinculado e aparece em `/orders/me`.
