# Plano de Implementação — Backend NestJS + MongoDB (Flora & Lis)

Documento de arquitetura e roadmap para o backend que alimentará o frontend
Next.js já existente. Objetivo: qualidade de código e arquitetura **nível
portfólio** — modular, testável, documentado e fácil de evoluir.

> **Premissa-chave:** o frontend já foi desenhado em torno do *Repository
> Pattern* (`lib/repositories/types.ts`). A migração mais elegante (e a melhor
> história de portfólio) é manter essas interfaces e trocar a implementação
> *mock* por uma que conversa via HTTP com a API NestJS. Nenhuma página, rota ou
> componente do front precisa mudar — só o *composition root*
> (`lib/repositories/index.ts`).

---

## 1. Decisões de arquitetura

| Tema | Decisão | Justificativa |
| --- | --- | --- |
| Framework | **NestJS 11** (Express adapter) | DI nativa, modular, opinativo, ótimo p/ demonstrar arquitetura limpa. |
| Banco | **MongoDB** via **Mongoose** | Schemas tipados, hooks, índices; pareia com os tipos atuais (`price` em centavos). |
| Estrutura do repo | **Monorepo pnpm workspaces** (`apps/web`, `apps/api`, `packages/shared`) | Permite compartilhar tipos/validações Zod entre front e back — fonte única de verdade real. |
| Validação | **Zod** via `nestjs-zod` | Reaproveita os schemas de `lib/validations/*` já existentes no front. |
| Auth | **JWT (HS256)** com `@nestjs/jwt` + Passport + bcrypt | Mesmo algoritmo/segredo (`AUTH_SECRET`) que o `proxy.ts` do Next já verifica → SSO transparente. |
| Docs | **Swagger/OpenAPI** (`@nestjs/swagger`) | `/api/docs` — essencial para portfólio. |
| Camadas | Controller → Service → Repository (abstração) → Mongoose Model | Domínio isolado do driver de banco; espelha a filosofia do front. |
| Testes | **Jest** (unit) + **Supertest** + **mongodb-memory-server** (e2e) | Cobertura real sem Mongo externo no CI. |
| DevOps | **Docker Compose** (Mongo + API) + **GitHub Actions** | Lint + typecheck + testes + build no CI. |

### Estrutura do monorepo

```
flora-lis/
├─ apps/
│  ├─ web/                  # o projeto Next.js atual (movido para cá)
│  └─ api/                  # NestJS
│     ├─ src/
│     │  ├─ main.ts
│     │  ├─ app.module.ts
│     │  ├─ config/                 # env (Zod), mongoose, swagger
│     │  ├─ common/                 # filters, interceptors, guards, decorators, pipes
│     │  ├─ modules/
│     │  │  ├─ auth/                 # login, JWT, guards, roles
│     │  │  ├─ users/                # admin users
│     │  │  ├─ products/
│     │  │  ├─ events/
│     │  │  ├─ registrations/        # inscrições em eventos (hoje PERDIDAS no mock)
│     │  │  ├─ orders/
│     │  │  └─ health/               # /health (Terminus)
│     │  └─ database/                # seed, migrations, conexão
│     └─ test/                       # e2e
└─ packages/
   └─ shared/             # tipos de domínio + schemas Zod (importados por web e api)
```

---

## 2. Modelagem de dados (Mongoose)

Mantém os shapes atuais de `types/*`. `price`/`discountPrice` em **centavos**
(inteiros). Cada schema com `timestamps: true` e `toJSON` mapeando `_id → id` e
removendo `__v`.

- **Product**: `slug` (único, índice), `name`, `category` (enum), `price`,
  `discountPrice?`, `images[]`, `stock`, `isActive`, `isFeatured`. Índices:
  `{ slug: 1 }` único, `{ category: 1, isActive: 1 }`, índice de texto em
  `name`/`description` para busca.
- **Event**: `slug` (único), `title`, `date`, `location`, `price`, `capacity`,
  `registered`, `isActive`. `registered` nunca pode passar de `capacity`
  (validação atômica — ver §4).
- **Order**: `items[]` (subdocumentos: `productId`, `name`, `unitPrice`,
  `quantity`), `subtotal`, `discount`, `total`, dados do cliente, `address`
  (subdoc), `status` (enum), `paymentMethod`. Total **recalculado no servidor**.
- **EventRegistration** (*novo*): `eventId` (ref), `name`, `phone`, `email?`,
  `createdAt`. **Hoje o mock valida e descarta esses dados** — o backend passa a
  persistir e a inscrição vira uma transação (cria registro + incrementa
  `registered`).
- **AdminUser**: `name`, `email` (único), `passwordHash`, `role`
  (`master | gerente`).

---

## 3. Padrão de cada módulo

Exemplo `products`:

```
products/
├─ products.module.ts
├─ products.controller.ts        # rotas HTTP + Swagger
├─ products.service.ts           # regras de negócio
├─ products.repository.ts        # abstração (interface + impl Mongoose)
├─ schemas/product.schema.ts     # Mongoose
└─ dto/                          # DTOs derivados dos schemas Zod do packages/shared
```

- **Controller**: só HTTP (validação via `ZodValidationPipe`, guards, Swagger).
- **Service**: regras (revalidação de preço, estoque, capacidade).
- **Repository**: isola o Mongoose — facilita teste e troca de driver.

---

## 4. Regras de negócio críticas (portadas do front, reforçadas)

1. **Preço do pedido recalculado no servidor** — já existe em
   `order.service.ts`; portar para `OrdersService`. Cliente nunca define preço.
2. **Baixa de estoque atômica**: usar `findOneAndUpdate` com filtro
   `{ _id, stock: { $gte: qty } }` e `$inc: { stock: -qty }`. Evita venda de
   estoque inexistente sob concorrência (o mock atual valida e debita em dois
   passos — aceitável em memória, frágil num banco real).
3. **Inscrição em evento atômica**: `findOneAndUpdate({ _id, isActive: true,
   $expr: { $lt: ['$registered', '$capacity'] } }, { $inc: { registered: 1 } })`.
   Se retornar `null` → esgotado (409). Persistir `EventRegistration` no mesmo
   fluxo.
4. **`discountPrice < price`** — validação já adicionada no Zod do front;
   compartilhada via `packages/shared`.
5. **IDs não-enumeráveis**: `_id` do Mongo (ObjectId) já não é sequencial por
   tempo, resolvendo a exposição de PII que os IDs `Date.now()` tinham.

---

## 5. Segurança

- **Auth**: `POST /auth/login` → valida bcrypt → assina **JWT HS256** com o
  **mesmo `AUTH_SECRET`** usado pelo `proxy.ts` do Next. Assim o middleware do
  front continua validando o token sem mudanças.
- **Guards**: `JwtAuthGuard` (rotas protegidas) + `RolesGuard` com decorator
  `@Roles('master','gerente')`. Endpoints públicos marcados com `@Public()`.
- **Hardening**: `helmet`, `@nestjs/throttler` (rate limit no login e em
  `POST /orders` / `register`), CORS restrito à origem do front,
  `ValidationPipe` global com `whitelist + forbidNonWhitelisted`.
- **Segredos** validados no boot via Zod (`config/env.validation.ts`) — falha
  rápido se `AUTH_SECRET`/`MONGODB_URI` faltarem em produção.

---

## 6. Mapa de endpoints (paridade com o front atual)

| Método | Rota | Acesso | Origem no front |
| --- | --- | --- | --- |
| POST | `/auth/login` | público | `app/admin/actions.ts` |
| POST | `/auth/logout` | auth | idem |
| GET | `/products` | público (`?onlyActive`) / admin | `/api/products` |
| GET | `/products/:slug` | público | páginas de produto |
| POST/PUT/DELETE | `/products/:id` | admin | `/api/products/[id]` |
| GET | `/events`, `/events/:slug` | público | `/api/events` |
| POST/PUT/DELETE | `/events/:id` | admin | `/api/events/[id]` |
| POST | `/events/:id/registrations` | público (rate-limited) | `/api/events/[id]/register` |
| POST | `/orders` | público (rate-limited) | `/api/orders` |
| GET | `/orders` | admin | `/api/orders` |
| GET | `/orders/:id` | **token de acesso** | `/api/orders/[id]` (sucesso) |
| PATCH | `/orders/:id/status` | admin | `/api/orders/[id]/status` |

> Detalhe de privacidade do pedido: além do `_id` não-enumerável, gerar um
> `accessToken` curto no pedido e exigir `?token=` no `GET /orders/:id` público,
> para o cliente abrir a página de sucesso sem expor PII a quem adivinhe o id.

---

## 7. Cross-cutting (`common/`)

- **Exception filter** global → formato de erro consistente
  `{ statusCode, error, message, issues? }` (compatível com o que o front já
  lê: `data.error`, `issues`).
- **Response interceptor** opcional (envelope `{ data }`) — ou manter o formato
  atual (`{ product }`, `{ orders }`) para zero mudança no front. **Recomendo
  manter o formato atual** para preservar a paridade.
- **Logging**: `nestjs-pino` (JSON estruturado, correlation id).
- **Swagger** em `/api/docs`.

---

## 8. Testes

- **Unit**: services (cálculo de pedido, baixa de estoque, capacidade de
  evento, auth). Mock dos repositories.
- **Integração**: repositories contra `mongodb-memory-server`.
- **E2E**: fluxos completos (login → CRUD produto; checkout → criação de pedido
  com revalidação de preço; inscrição esgotada → 409) via Supertest.
- Meta de cobertura: ≥ 80% nas camadas service/repository.

---

## 9. DevOps

- **`docker-compose.yml`**: serviço `mongo` + `api`. `.env` para `MONGODB_URI`,
  `AUTH_SECRET`, `CORS_ORIGIN`.
- **Seed script** (`pnpm --filter api seed`): popula produtos/eventos a partir
  de `lib/data/*.mock.ts` (reaproveitados via `packages/shared`) e cria o admin
  com hash bcrypt.
- **CI (GitHub Actions)**: `lint → typecheck → test → build` para `web` e `api`.

---

## 10. Integração com o frontend (a parte que "vende" a arquitetura)

1. Criar `lib/repositories/*.api.ts` implementando as **mesmas interfaces** de
   `types.ts`, agora com `fetch` para a API Nest (server-side nos Server
   Components; o token de admin vem do cookie httpOnly).
2. Trocar as instâncias em `lib/repositories/index.ts`:
   ```ts
   product: new ApiProductRepository(env.API_URL)  // antes: MockProductRepository
   ```
3. **Login**: a Server Action passa a chamar `POST /auth/login` da API,
   recebe o JWT e grava no cookie `flora_session` (mesmo nome/segredo). O
   `proxy.ts` continua funcionando sem alteração.
4. Os *route handlers* em `app/api/*` podem (a) virar um BFF fino que repassa
   para a Nest, ou (b) ser removidos em favor de chamadas diretas via
   repositories. **Recomendo (a)** durante a transição para não quebrar os
   componentes client que usam `fetch('/api/...')` (ex.: `orders-manager`,
   `checkout-form`).

> Resultado: a promessa do README ("troque o mock por Mongo sem mudar as telas")
> é cumprida literalmente — só que o "Mongo" agora está atrás de uma API Nest
> própria, com auth, validação e testes.

---

## 11. Roadmap incremental

| Fase | Entregável | "Done" |
| --- | --- | --- |
| 0 | Monorepo pnpm + `packages/shared` (tipos + Zod movidos) | `web` builda importando de `shared`. |
| 1 | Scaffold Nest + config (Zod env) + Mongoose + `/health` + Swagger | `GET /health` 200; `/api/docs` no ar. |
| 2 | Módulos `products` e `events` (schema, repo, service, CRUD, seed) | CRUD testado contra memory-server. |
| 3 | `auth` + `users` + guards + JWT compartilhado | login admin emite token aceito pelo `proxy.ts`. |
| 4 | `orders` (revalidação + baixa atômica) + `registrations` (atômico) | e2e checkout e inscrição esgotada passam. |
| 5 | Hardening (helmet, throttler, CORS, filtro de erro, pino) | testes de rate-limit/erro verdes. |
| 6 | Integração front: `Api*Repository` + login via API | site roda 100% contra a Nest. |
| 7 | Docker Compose + CI + cobertura ≥ 80% | pipeline verde. |

---

### Apêndice — dependências previstas (apps/api)

`@nestjs/{common,core,platform-express,config,jwt,mongoose,swagger,terminus,throttler}`,
`mongoose`, `passport`, `passport-jwt`, `@nestjs/passport`, `bcryptjs`,
`nestjs-zod`, `zod`, `helmet`, `nestjs-pino`, `pino-http`.
Dev: `jest`, `ts-jest`, `supertest`, `mongodb-memory-server`, `@types/*`.
