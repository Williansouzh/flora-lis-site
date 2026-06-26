# Arquitetura — Flora & Lis

Monorepo com dois aplicativos independentes que se comunicam por HTTP:

```
┌─────────────────────────────┐        ┌──────────────────────────────┐
│  Web (Next.js 16, App Router)│  HTTP  │  API (NestJS 11 + Mongoose)   │
│  - Vitrine / carrinho / checkout      │  - Domínios: products, events │
│  - Painel admin             │ ─────► │    orders, stock, metrics,     │
│  - BFF (route handlers)     │  cookie│    payments, notifications     │
└─────────────────────────────┘  JWT   └──────────────┬───────────────┘
                                                        │
                                                  ┌─────▼─────┐
                                                  │  MongoDB  │
                                                  └───────────┘
```

## Padrões transversais

- **Repository Pattern** dos dois lados. No front, as telas dependem só das
  interfaces em [`lib/repositories/types.ts`](lib/repositories/types.ts); a
  implementação concreta (`*.repository.api.ts`) fala HTTP. Na API, o fluxo é
  sempre **Controller → Service → Repository → Model**.
- **BFF (Backend for Frontend)**: os route handlers em `app/api/**` encaminham
  para a API anexando o token JWT do cookie `httpOnly` **somente no servidor** —
  o token nunca chega ao browser.
- **Sessões em cookie `httpOnly`**: `flora_session` (admin) e `flora_customer`
  (cliente). Login do cliente é **opcional** no checkout.
- **Preços em centavos** (inteiros) ponta a ponta — sem ponto flutuante.
- **Validação na borda**: `class-validator` (API) + Zod (front), com whitelist e
  `forbidNonWhitelisted` no `ValidationPipe`.

## Domínios da API

| Módulo | Responsabilidade |
| --- | --- |
| `products` | Catálogo. Estoque é a **verdade atômica** de disponibilidade (`findOneAndUpdate` com `$gte`). Campo `cost` para margem. |
| `orders` | Checkout. Recalcula preços no servidor, debita estoque atômico com **rollback**, congela `unitCost` por item (COGS) e gera o **PIX**. |
| `stock` | Ledger imutável (`StockMovement`) + **lotes com validade** (`StockLot`) consumidos em **FEFO**. Reposição, ajuste, perda e alerta de vencimento. |
| `metrics` | KPIs por **aggregation pipeline** (cálculo no banco), em paralelo. Faturamento, lucro/margem, ruptura, perdas, valor de estoque, a vencer. |
| `payments` | Geração do **BR Code PIX** (EMV + CRC16), offline, com valor embutido. |
| `notifications` | Porta de saída (`NotificationChannel`) com canal de console; pronto para WhatsApp/e-mail. Disparada em criar pedido / mudar status. |

### Estoque: dois níveis

`Product.stock` é o número autoritativo para disponibilidade (decremento
atômico, sem oversell). Abaixo dele, os **lotes** (`StockLot`) são uma camada
contábil mantida em sincronia **best-effort** — o mesmo princípio do ledger de
movimentos. Vendas, perdas e ajustes negativos consomem os lotes na ordem
**FEFO** (vence antes, sai antes); lotes sem validade vão por último.

### Margem e lucro

`Product.cost` guarda o custo corrente (atualizado na reposição com custo
informado). Cada item de pedido congela `unitCost` no momento da venda, então o
KPI de **lucro = receita − COGS** é exato por período, não uma estimativa sobre
o custo atual.

## Segurança

- JWT HS256 com `AUTH_SECRET` compartilhado (mín. 32 chars, validado no boot).
- Guards globais: autenticação (respeita `@Public`) → autorização por papel →
  rate limit (`@nestjs/throttler`).
- `helmet`, CORS restrito, Joi validando o ambiente (fail-fast).
- Leitura pública do pedido exige `accessToken` (anti-enumeração / PII).

## Qualidade

- **CI** (`.github/workflows/ci.yml`): build + e2e da API e typecheck + build do
  web a cada push/PR.
- **Testes e2e** da API com `mongodb-memory-server` cobrindo checkout, auth,
  ledger de estoque, FEFO/lotes, métricas e PIX.
- **Docker Compose** orquestra `mongo + api + web + seed` com healthchecks.
