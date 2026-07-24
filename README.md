# Flora & Lis — Floricultura

E-commerce romântico de floricultura com vitrine pública, carrinho, checkout com
Pix + WhatsApp, página de eventos/workshops e um painel administrativo completo.

Construído com **Next.js 16 (App Router)**, **React 19**, **TypeScript**,
**Tailwind CSS v4** e **Zustand** no front, e uma API **NestJS 11 + MongoDB
(Mongoose)** no backend. O front fala com a API por uma camada de repositórios
(BFF), então trocar a fonte de dados não exige mudar nenhuma tela.

> Arquitetura, domínios e decisões de design: **[ARCHITECTURE.md](ARCHITECTURE.md)**.

### Funcionalidades de gestão

- **Estoque auditável**: ledger imutável de movimentos (entrada/venda/ajuste/perda).
- **Perecibilidade (FEFO)**: lotes com validade, consumo do que vence primeiro e
  alerta de "a vencer".
- **Custo & margem**: custo por produto, margem no catálogo e lucro real por
  período (COGS congelado na venda).
- **KPIs**: dashboard de faturamento, lucro, ruptura, perdas e valor de estoque.
- **PIX copia-e-cola**: BR Code (EMV) gerado com o valor do pedido embutido.
- **Notificações** de pedido (canal de console; pronto para WhatsApp/e-mail).

---

## Início rápido

```bash
pnpm install
cp .env.example .env.local   # ajuste os valores
pnpm dev
```

A aplicação sobe em `http://localhost:3000`.

### Credenciais do admin (seed)

Defina `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` no ambiente local antes de
executar o seed. A senha é armazenada somente como hash bcrypt no MongoDB.
Produção exige ainda `ALLOW_PRODUCTION_SEED=true` apenas na execução
intencional, e recusa conta/senha demo ou senha com menos de 16 caracteres.

### Clientes de teste (seed)

| Campo | Valor |
| --- | --- |
| E-mails | `ana.demo@floraelis.com.br`, `bruno.demo@floraelis.com.br`, `camila.demo@floraelis.com.br`, `daniel.demo@floraelis.com.br` |
| Senha | `cliente123` |

Esses clientes vêm com pedidos de demonstração vinculados para testar o fluxo
de `/conta`, `/checkout` e do painel administrativo com mais contexto real.

---

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `AUTH_SECRET` | Em produção | Segredo para assinar o JWT de sessão. Em dev há um fallback. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Não | Número que recebe os pedidos (só dígitos, com DDI/DDD). |
| `NEXT_PUBLIC_PIX_KEY` | Não | Chave Pix exibida no pagamento. |

---

## Estrutura do projeto

```
app/
  (site)/            # Vitrine pública (layout com header/footer/carrinho)
    page.tsx         #   Home: hero, stories, coleções, destaques, eventos, depoimentos
    produtos/        #   Catálogo + filtros e página de produto
    eventos/         #   Lista de eventos + detalhe com inscrição
    sobre/           #   Sobre a floricultura
    checkout/        #   Checkout + página de sucesso (Pix + WhatsApp)
  admin/
    login/           #   Login (Server Action)
    (dashboard)/     #   Área protegida: visão geral, produtos, eventos, pedidos
  api/               # Route Handlers (orders, products, events, registrations)

components/
  layout/  home/  products/  events/  cart/  checkout/  admin/  ui/

lib/
  data/              # Seeds (mock) de produtos, eventos e usuário admin
  repositories/      # Interfaces + implementação em memória (troque por Mongo aqui)
  services/          # auth/session (JWT), order, pix, whatsapp
  validations/       # Schemas Zod (fonte única de verdade client + servidor)
  utils/             # Formatação (moeda BRL, datas, máscaras)
  constants/

store/               # Zustand (carrinho, persistido em localStorage)
types/               # Tipos de domínio (espelham documentos futuros do Mongo)
proxy.ts             # Middleware (Next 16): protege /admin/*
```

### Por que `app/` na raiz (e não `src/`)

O scaffold do projeto já usa `app/` na raiz com o alias `@/*` apontando para a
raiz. Mantive essa convenção para não quebrar os imports existentes e os
arquivos padrão do template. Todo o código de domínio fica isolado em `lib/`,
`components/`, `store/` e `types/`, então mover para `src/` no futuro é uma
operação puramente mecânica.

---

## Arquitetura de dados (pronta para MongoDB)

O ponto-chave do projeto é o **padrão Repository**. As telas e os Route Handlers
nunca acessam os dados diretamente — eles dependem das interfaces em
`lib/repositories/types.ts`:

```ts
export interface IProductRepository {
  findAll(opts?: { onlyActive?: boolean; onlyFeatured?: boolean; category?: ProductCategory }): Promise<Product[]>
  findBySlug(slug: string): Promise<Product | null>
  create(input: ProductInput): Promise<Product>
  update(id: string, input: Partial<ProductInput>): Promise<Product | null>
  delete(id: string): Promise<boolean>
  // ...
}
```

Hoje a implementação é `MockProductRepository` (em memória). Para migrar para o
MongoDB:

1. Instale o driver: `pnpm add mongodb`.
2. Crie `MongoProductRepository implements IProductRepository`.
3. Troque a instância exportada em `lib/repositories/index.ts`.

Nenhum componente, página ou rota precisa mudar. Os tipos de domínio em
`types/` já espelham o formato dos documentos (`id` em vez de `_id`, valores
monetários em **centavos** para evitar erros de ponto flutuante).

> Observação: os repositórios mock guardam estado em memória do servidor, então
> os dados criados pelo admin são reiniciados a cada restart do dev server.
> Isso é esperado enquanto o MongoDB não está conectado.

### Backend real (NestJS + MongoDB) — já integrado

O backend vive em [`./api`](./api) — **NestJS 11 + MongoDB (Mongoose)**, com
autenticação JWT (admin e cliente), login **opcional** do cliente no checkout,
recálculo de preço no servidor, baixa de estoque atômica, Swagger, testes
(unit + e2e) e Docker. Ver [`api/README.md`](./api/README.md) e o roadmap em
[`BACKEND_PLAN.md`](./BACKEND_PLAN.md).

**A integração está concluída**: as implementações em `lib/repositories/*.api.ts`
cumprem as mesmas interfaces de `lib/repositories/types.ts` e conversam com a API
via HTTP — nenhuma página/componente precisou mudar, só o composition root
(`lib/repositories/index.ts`). Os tokens usam o mesmo `AUTH_SECRET` (HS256),
então o `proxy.ts` valida no Edge as sessões emitidas pela API.

Como os dados são lidos no servidor (Server Components, Route Handlers que atuam
como **BFF**, Server Actions), o token de admin/cliente — guardado em cookie
**httpOnly** — é repassado como Bearer **somente no servidor**; o browser nunca
toca no token.

#### Rodar tudo com Docker (recomendado)

O `docker-compose.yml` da raiz sobe a stack inteira — **MongoDB + API + Front**:

```bash
docker compose up --build -d                  # mongo + api + web
docker compose --profile seed run --rm seed   # popula o banco (1x)
```

- Front: <http://localhost:3000>
- API v1 + Swagger: <http://localhost:4000/api/v1> · <http://localhost:4000/api/docs>
- Admin: `/admin/login` — use `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`

`AUTH_SECRET` é compartilhado entre `api` e `web` (mesmo segredo HS256) e tem um
default só para dev; em produção, exporte-o antes do `up`. O front fala com a API
pela rede interna do compose (`API_URL=http://api:4000/api/v1`), nunca pelo browser.

As **imagens enviadas pelo admin** são validadas pelos bytes, decodificadas e
reencodadas em WebP sem metadados. Em desenvolvimento ficam no volume
`uploads-data`/`./uploads`. Produção falha no boot sem `S3_BUCKET` e
`S3_BASE_URL` HTTPS: a URL same-origin `/uploads/*` redireciona ao CDN. A quota
por loja usa `UPLOAD_QUOTA_BYTES` (250 MB por padrão). O volume de produção é
montado somente para leitura enquanto ainda houver URLs locais legadas.

Encerrar: `docker compose down` (ou `down -v` para apagar também o volume do Mongo).

#### Rodar sem Docker (dev local)

```bash
# 1) API (terminal 1) — usa pnpm (corepack enable)
cd api && cp .env.example .env   # ajuste AUTH_SECRET (>=32 chars)
docker compose up -d mongo && pnpm install && pnpm seed && pnpm start:dev

# 2) Front (terminal 2) — aponte para a API e use o MESMO AUTH_SECRET
#    em .env.local:  API_URL=http://localhost:4000/api/v1
pnpm dev
```

---

## Fluxos principais

- **Compra:** produto → carrinho (drawer) → `/checkout` → o pedido é criado via
  `POST /api/v1/orders` (os preços são **revalidados no servidor**, nunca confiando
  no cliente) → tela de sucesso com chave **Pix** e botão de **WhatsApp** já
  preenchido com o resumo do pedido.
- **Eventos:** lista → detalhe → inscrição via `POST /api/v1/events/:id/register`
  (controla capacidade/lotação).
- **Admin:** login com sessão JWT em cookie `httpOnly`; o `proxy.ts` protege
  todas as rotas `/admin/*`; CRUD de produtos e eventos e atualização de status
  dos pedidos.

---

## Segurança

- Sessão via **JWT assinado** (`jose`) em cookie `httpOnly`, `sameSite=lax` e
  `secure` em produção.
- Senhas com **bcrypt**.
- Rotas de escrita (`/api/v1/products`, `/api/v1/events`, status de pedidos) exigem
  sessão de admin.
- Validação com **Zod** compartilhada entre client e servidor.
- O total do pedido é **recalculado no servidor** a partir do catálogo.

---

## Scripts

| Comando | Ação |
| --- | --- |
| `pnpm dev` | Ambiente de desenvolvimento |
| `pnpm build` | Build de produção |
| `pnpm start` | Sobe o build de produção |
| `pnpm lint` | Lint |
