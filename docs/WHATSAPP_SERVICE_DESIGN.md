# Flora & Lis — Serviço de Venda por WhatsApp (design completo)

Documento **autossuficiente** para desenvolver o canal de venda por WhatsApp em
um **repositório separado**. Reúne o contexto do sistema principal ("core"), o
padrão de mercado de conversational commerce, a arquitetura do serviço e o
**contrato de integração exato** com o core. Um dev que nunca viu o core deve
conseguir construir o serviço só com este arquivo.

- Roadmap resumido (visão de produto): [`WHATSAPP_SERVICE_ROADMAP.md`](WHATSAPP_SERVICE_ROADMAP.md)
- Onde ele se encaixa na estratégia: [`COMPETITIVE_ROADMAP.md`](COMPETITIVE_ROADMAP.md)

---

## 1. Contexto do sistema Flora & Lis (o "core")

### 1.1 O que é
SaaS **vertical multi-tenant** para floriculturas: cada loja tem a própria
vitrine online + painel de gestão, sob subdomínio/domínio próprio. O core cobre
catálogo, checkout, **pagamento (Mercado Pago: Pix + cartão)**, estoque com
ledger, pedidos, PDV de balcão, e emissão **fiscal** (em desenvolvimento).

### 1.2 Arquitetura macro
- **BFF**: Next.js 16 (App Router) — SSR da vitrine + route handlers.
- **API**: NestJS 11 — regra de negócio; **única a tocar o banco**.
- **Banco**: MongoDB (replica set; transações no checkout).
- **Contrato**: API versionada em `/api/v1/*`, com **OpenAPI** gerado
  (`api/openapi/v1.json`). É a interface que o serviço de WhatsApp consome.

### 1.3 Multi-tenancy (essencial)
- A loja é resolvida pelo **host** da requisição: `{slug}.dominio` ou domínio
  próprio verificado.
- Internamente, um middleware resolve o host → `tenant` e abre o **contexto de
  tenant** da request. O BFF encaminha o host no header **`x-tenant-host`**; a
  API resolve o tenant a partir dele.
- **Todo dado é escopado por `tenantId`** (plugin Mongoose) — uma query nunca
  cruza duas lojas. O serviço de WhatsApp precisa, portanto, **sempre dizer de
  qual loja** é a operação (via host/tenant — ver §6).

### 1.4 Autenticação e papéis
- Sessão por **JWT (HS256)** assinado com `AUTH_SECRET`; papéis:
  `superadmin | master | gerente | caixa | customer`.
- Rotas **públicas** (`@Public()`) para a vitrine/checkout; rotas **admin**
  exigem papel; o BFF admin usa CSRF double-submit.
- O checkout (`POST /orders`) é **público** com login **opcional** (cliente
  logado vincula o pedido; sem login, é pedido de convidado). **É por aqui que o
  serviço de WhatsApp cria pedidos** — sem precisar de sessão de usuário.

### 1.5 Domínios relevantes para o WhatsApp
- **Produtos**: catálogo por loja, com variações (`variantLabel` + preço), preço
  com desconto, estoque, imagens.
- **Pedido/checkout**: `POST /orders` recalcula preço no servidor, **debita
  estoque atomicamente** e inicia o pagamento. Aceita **`idempotencyKey`**
  (reenvio de rede não duplica pedido).
- **Pagamento**: Mercado Pago — **Pix** (gera BR Code "copia e cola"/QR) e
  **cartão** (Checkout Pro, `init_point`/link). O pedido volta com o `pixCode`
  quando é Pix.
- **Estoque**: baixa atômica no checkout; ledger FEFO; custo congelado.
- **Fiscal** (em desenvolvimento): emissão dirigida por pagamento confirmado —
  reusada automaticamente por qualquer pedido, inclusive os do WhatsApp.
- **Outbox de eventos** (transacional, por tenant): tipos `order.created` e
  `order.status_changed`. **É a fonte para notificar o cliente** no WhatsApp.

### 1.6 Padrões que o serviço deve respeitar/reusar
- **Idempotência** (chave por operação), **outbox + retry/backoff** para efeitos
  assíncronos, **segredos cifrados** por loja (AES-256-GCM via um
  `SecretEncryptionService` — é assim que o token do Mercado Pago é guardado; o
  token do WhatsApp seguirá o mesmo padrão).

---

## 2. Padrão de mercado — conversational commerce no WhatsApp

### 2.1 As três formas de integrar (escolha importa)
| Opção | O que é | Veredito |
|---|---|---|
| **Cloud API (Meta)** | API oficial hospedada pela Meta | ✅ **Recomendada** — oficial, estável, grátis de infra, com templates/catálogo |
| **BSP** (Twilio, 360dialog, Gupshup…) | Revendedor oficial que embrulha a Cloud API | ✅ Alternativa — simplifica cobrança/aprovação; custo extra |
| **Não-oficial** (Baileys, wppconnect) | Automação do WhatsApp Web | ❌ **Proibido aqui** — viola os Termos; **risco de banir o número da loja**. Inaceitável vendendo em nome de clientes |

### 2.2 Conceitos que você VAI usar
- **WABA** (WhatsApp Business Account) e **`phone_number_id`** — cada número tem
  um id; é a chave para saber **de qual loja** vem/para qual vai a conversa.
- **Business verification** — a loja verifica o negócio na Meta (gargalo externo,
  como o certificado no fiscal).
- **Message templates (HSM)** — mensagens **iniciadas pela loja** fora da janela
  de 24h exigem **template aprovado** pela Meta (ex.: confirmação de pedido,
  pagamento, "saiu para entrega").
- **Janela de atendimento de 24h** — depois que o cliente escreve, você tem 24h
  de mensagens livres; fora disso, só template.
- **Pricing por conversa** — a Meta cobra por conversa (categorias
  utility/marketing/service). **Modelar no preço do plano.**
- **Opt-in** — o cliente precisa ter consentido receber mensagens (casa com a
  LGPD que o core já implementa).

### 2.3 Tipos de mensagem
- **Interativas**: *list messages* (menu), *reply buttons*, **product/catalog
  messages** (catálogo Meta), **WhatsApp Flows** (formulários guiados) e **carrinho**.
- **Mídia**: imagens dos arranjos.
- **Webhooks**: mensagens recebidas + *status callbacks* (entregue/lido). Toda
  requisição de webhook vem **assinada** (`X-Hub-Signature-256`, HMAC do corpo
  com o App Secret) — **validar sempre**.

---

## 3. Escopo e fronteira do serviço (bounded context)

**O serviço é dono da CONVERSA. O core é dono do NEGÓCIO.**

| O serviço FAZ | O serviço NÃO faz (delega ao core) |
|---|---|
| Receber/enviar mensagens (Meta) | Calcular preço |
| Manter estado da conversa/sessão | Debitar estoque |
| Guiar o fluxo (catálogo→carrinho→pagamento) | Criar cobrança/gerar Pix |
| Resolver a loja pelo `phone_number_id` | **Criar o pedido** |
| Enviar link/QR de pagamento e notificações | Emitir nota fiscal |
| (opcional) NLU/IA da conversa | Guardar catálogo/estoque como verdade |

Consequência: o pedido do WhatsApp entra pelo **mesmo `POST /orders`** do site e
passa pelo **mesmo núcleo atômico** (preço + estoque + pagamento + fiscal). Zero
regra duplicada; consistência e fiscal "de graça".

---

## 4. Arquitetura do serviço

```mermaid
flowchart LR
  C["Cliente<br/>WhatsApp"] <--> META["Meta Cloud API"]
  META -- "webhook (msg + status)" --> WR["Webhook Receiver<br/>(verifica assinatura)"]
  WR --> DE["Dialog Engine<br/>(máquina de estados)"]
  DE <--> SS[("Session Store<br/>Redis (TTL)")]
  DE <--> CACHE[("Catálogo cacheado<br/>por loja")]
  DE -- "GET /products / POST /orders" --> CORE["Core API<br/>/api/v1"]
  DE -- "enviar msg/template" --> META
  CORE -- "order.status_changed" --> NOTIF["Notificador"]
  NOTIF -- "template aprovado" --> META
  DE -. "NLU (fase 2)" .-> AI["IA / Claude"]
```

### 4.1 Componentes
1. **Webhook Receiver** — endpoint HTTP público que a Meta chama. Verifica a
   assinatura, **deduplica por `message.id`** (a Meta reentrega), enfileira e
   responde `200` rápido (processamento assíncrono).
2. **Tenant Resolver** — mapeia `phone_number_id` → loja (via core, §6.2). Cacheia.
3. **Dialog Engine** — máquina de estados da conversa (§5). Stateless entre
   requests; todo estado vive no Session Store.
4. **Session Store (Redis)** — estado por contato (`{ waId, tenantId, state,
   cart, deliveryChoice, ... }`), com TTL (ex.: 24h + folga).
5. **Catálogo cacheado** — snapshot dos produtos da loja (do core), revalidado
   por TTL curto. Preço/estoque **sempre reconferidos** pelo core na criação.
6. **Notificador** — consome `order.status_changed` do core e dispara templates.
7. **NLU/IA (fase 2)** — interpreta linguagem natural e recomenda.

### 4.2 Stack sugerida
- **NestJS** (mesma stack do core → reaproveita conhecimento, SDK gerado do
  OpenAPI, padrão de módulos) **ou** Fastify enxuto se preferir leveza.
- **Redis** (sessão + fila/BullMQ para envio/retry, mesmo racional da outbox).
- **openapi-typescript** contra o `api/openapi/v1.json` do core → cliente
  tipado do core (o core já publica esse contrato).

### 4.3 Estrutura de pastas (sugestão)
```
src/
  webhook/        # receiver + verificação de assinatura + dedupe
  dialog/         # máquina de estados, passos do fluxo
  session/        # repositório Redis da sessão
  meta/           # cliente da Cloud API (enviar msg, templates, mídia)
  core/           # cliente tipado do core (products, orders, resolve-tenant)
  notify/         # consumidor de order.status_changed → templates
  tenant/         # resolver phone_number_id -> tenant (cache)
  ai/             # (fase 2) NLU
  config/         # env, validação
test/
```

---

## 5. Fluxo de conversa (dialog engine)

```mermaid
stateDiagram-v2
  [*] --> Saudacao
  Saudacao --> Navegando: cliente inicia
  Navegando --> Item: escolhe produto (list/botão)
  Item --> Navegando: adiciona ao carrinho / continuar
  Navegando --> Entrega: "finalizar"
  Entrega --> Endereco: escolheu entrega
  Entrega --> Pagamento: escolheu retirada
  Endereco --> Pagamento: CEP + endereço ok
  Pagamento --> Confirmado: POST /orders + link/QR pago
  Confirmado --> [*]
  Confirmado --> StatusUpdates: order.status_changed
```

**Notas de implementação**
- Cada passo usa **mensagens interativas** (list/buttons) — reduz erro de
  digitação e acelera. Fallback em texto livre → NLU (fase 2).
- **Entrega vs retirada** e **endereço** mapeiam 1:1 para os campos do
  `POST /orders` (§6.1). CEP valida no formato do core.
- No passo de pagamento: cria o pedido no core, recebe o **`pixCode`** (Pix) ou o
  **link do Checkout Pro** (cartão) e envia no chat. Confirmação vem por evento
  (§6.4), não por polling.
- Persistir um **carrinho** na sessão espelhando os itens que virarão
  `items[]` do pedido.

---

## 6. Contrato de integração core ↔ serviço

### 6.1 O que o core JÁ expõe (usar como está)

**Listar catálogo da loja** — `GET /api/v1/products` (público, escopado por
tenant via `x-tenant-host`):
```http
GET /api/v1/products?limit=100
x-tenant-host: rosa-espinho.floraelis.com.br
```
```jsonc
// resposta (resumo dos campos úteis)
{ "products": [
  { "id": "665...", "name": "Buquê Rosé", "slug": "buque-rose",
    "price": 18000, "discountPrice": null, "stock": 12,
    "images": ["https://cdn/.../1.jpg"],
    "variants": [{ "label": "M", "price": 18000 }, { "label": "G", "price": 24000 }] }
]}
```

**Criar o pedido** — `POST /api/v1/orders` (público; login opcional). Este é o
coração da integração. Campos (do `CreateOrderDto`):
```jsonc
{
  "items": [{ "productId": "665...", "quantity": 1, "variantLabel": "M" }],
  "customerName": "Maria Silva",
  "customerPhone": "5585999990000",       // o próprio waId do cliente
  "customerEmail": null,
  "deliveryMethod": "entrega",            // "entrega" | "retirada"
  "address": {                             // obrigatório se entrega
    "recipientName": "Maria Silva", "street": "Rua X", "number": "100",
    "complement": "", "neighborhood": "Centro", "city": "Fortaleza",
    "state": "CE", "zipCode": "60000-000", "deliveryNotes": ""
  },
  "pickupPointId": null,                   // obrigatório se retirada
  "giftCard": { "message": "Feliz aniversário!", "from": "João", "to": "Maria" },
  "deliveryDate": "2026-08-01",            // opcional
  "deliveryTimeWindow": "tarde",           // opcional: manha|tarde|noite
  "couponCode": null,                      // opcional
  "idempotencyKey": "wa:<waId>:<hash-do-carrinho>"  // ESSENCIAL
}
```
Resposta: o pedido criado, já com a inicialização de pagamento. Para **Pix**,
vem o **`pixCode`** (BR Code copia-e-cola) e o `accessToken` do pedido; para
**cartão**, o fluxo devolve o link do **Checkout Pro**. Envie isso no chat.

> Use sempre `idempotencyKey` derivada da conversa/carrinho — se a rede falhar e
> você reenviar, o core devolve o MESMO pedido, sem duplicar nem debitar estoque
> duas vezes.

**Ler status/detalhe do pedido (público, por token)** —
`GET /api/v1/orders/{id}?token={accessToken}` (fallback caso queira consultar sob
demanda; o caminho preferido é o evento em §6.4).

### 6.2 O que ADICIONAR no core (pequeno, 3 itens)

1. **Resolver loja por `phone_number_id`** (rota interna, auth de serviço):
```http
GET /api/v1/internal/whatsapp/resolve?phoneNumberId=1234567890
Authorization: Bearer <service-token>
```
```jsonc
{ "tenantId": "665...", "tenantHost": "rosa-espinho.floraelis.com.br",
  "accessToken": "<token da Cloud API da loja, decifrado>",
  "templates": { "orderConfirmed": "pedido_confirmado", "outForDelivery": "saiu_entrega" } }
```
(O core guarda a config de WhatsApp da loja **cifrada** e a devolve só para o
serviço autenticado. O `tenantHost` é o que o serviço manda como `x-tenant-host`
nas chamadas seguintes.)

2. **Credencial de serviço** — um papel/segredo **de serviço** (nem admin, nem
   cliente) que autoriza só o necessário: `internal/whatsapp/resolve`,
   `GET /products`, `POST /orders`. Pode ser um **JWT de serviço** assinado com
   um segredo dedicado ou uma **API key por plataforma** validada por um guard.

3. **Entrega do evento `order.status_changed` ao serviço** — a outbox do core já
   produz esse evento; adicionar um **assinante/webhook** que faz `POST` no
   serviço (ou publica numa fila que o serviço consome):
```jsonc
// core -> serviço
{ "type": "order.status_changed", "tenantId": "665...",
  "orderId": "777...", "status": "confirmado", "customerPhone": "5585999990000" }
```
O serviço mapeia `status` → template e notifica o cliente.

### 6.3 Autenticação serviço → core
Header `Authorization: Bearer <service-token>` + `x-tenant-host` para escopar a
loja. O core valida o token de serviço num guard dedicado e **não** aceita esse
token em rotas de admin. Rotacionável; um por ambiente.

### 6.4 Eventos core → serviço (notificações)
Preferir **push** (webhook do core → serviço, com retry/backoff da outbox) a
polling. O serviço expõe um endpoint autenticado para receber os eventos e, para
cada um, dispara o template aprovado correspondente (respeitando a janela de 24h
e o opt-in).

---

## 7. Modelo de dados do serviço

O serviço guarda **só o que é da conversa** (o resto é do core):
- **Session** (Redis): `{ waId, tenantId, state, cart: [{productId, variantLabel,
  quantity, name, price}], delivery: {...}, updatedAt }`, TTL ~24–48h.
- **Inbound dedupe**: set/among Redis com `message.id` (TTL curto) para ignorar
  reentregas da Meta.
- **(Opcional) log de mensagens** para auditoria/depuração (sem PII além do
  necessário; alinhar à LGPD).
- **Config de WhatsApp por loja** → **mora no core** (fonte da verdade,
  pro-gated, token cifrado). O serviço só cacheia o resultado do `resolve`.

---

## 8. Multi-tenant, plano e segredos
- **Gate de plano**: recurso **pro** (flag no core, estilo `allowPaymentGateway`).
- **Config por loja** (no core, painel pro): `wabaId`, `phoneNumberId`,
  `accessToken` (**cifrado**, mesmo `SecretEncryptionService` do token MP),
  nomes dos templates aprovados, número de exibição.
- **Topologia**: **número por loja** (recomendado — marca própria e isolamento)
  ou número **compartilhado** com roteamento (entrada mais barata, menos
  white-label). O `phone_number_id` é sempre a chave de roteamento.

---

## 9. Templates e notificações proativas (regras Meta + LGPD)
- Cadastrar e **aprovar** templates: confirmação de pedido, aviso de pagamento,
  "saiu para entrega", "entregue". Categoria correta (utility) evita preço de
  marketing.
- **Opt-in obrigatório** — só notificar quem consentiu (o core já tem base LGPD;
  registrar o consentimento e permitir opt-out).
- Fora da janela de 24h → **só template**. Dentro → mensagens livres.

---

## 10. Segurança
- **Verificar `X-Hub-Signature-256`** de todo webhook da Meta (HMAC-SHA256 do
  corpo cru com o App Secret). Rejeitar o que não bate.
- **Verify token** no handshake de configuração do webhook (GET challenge).
- **Segredos cifrados** e isolados por loja; nunca logar token.
- **Rate limit** por contato/loja; **dedupe** de inbound.
- **Idempotência** ao criar pedido (chave por carrinho/conversa).
- Endpoint de eventos do core → serviço **autenticado** (assinatura/secret).

---

## 11. Fases de implementação

**Fase 1 — MVP (vender)**
- Cloud API + webhook (assinatura, dedupe).
- Resolver tenant por `phone_number_id` (core §6.2).
- Fluxo guiado por botões/list: catálogo → carrinho → entrega/retirada → endereço
  → **`POST /orders`** → enviar `pixCode`/link.
- Notificação de status via template (evento §6.4).
- Só plano pro.

**Fase 2 — IA conversacional**
- NLU (pedido em linguagem natural, dúvidas, recomendação); handoff humano.

**Fase 3 — Expansão de canal**
- **Instagram** (mesma engine Meta), **carrinho abandonado no WhatsApp**,
  **broadcast de campanhas** (com opt-in), **catálogo Meta** sincronizado com o
  feed de produtos do core.

---

## 12. Ambiente de desenvolvimento
- **Meta**: criar app no Meta for Developers, adicionar WhatsApp, usar o **número
  de teste** da Cloud API no início; `ngrok`/túnel para o webhook local.
- **Env vars** (exemplo):
  ```
  META_APP_SECRET=...            # verificação de assinatura do webhook
  META_VERIFY_TOKEN=...          # handshake do webhook
  META_GRAPH_URL=https://graph.facebook.com/v20.0
  CORE_API_URL=https://api.floraelis.com.br/api/v1
  CORE_SERVICE_TOKEN=...         # credencial de serviço (§6.3)
  REDIS_URL=redis://...
  # token da Cloud API é POR LOJA e vem do core (resolve), não fica em env
  ```
- **Testes**: unitar o dialog engine (máquina de estados) com o core mockado;
  contract tests contra o OpenAPI do core; simular webhooks da Meta.
- **Deploy**: começar como container à parte no mesmo host/Compose do core;
  evoluir para deploy/escala independentes. Reaproveitar os gates de CI do core
  (lint 0, testes, contrato) no repo novo.

---

## 13. Decisões em aberto
1. **Número por loja vs compartilhado?** → recomendo por loja; compartilhado como
   plano de entrada.
2. **Cloud API direta vs BSP?** → começar na Cloud API; BSP se escalar (cobrança/
   aprovações mais simples).
3. **IA na fase 1 ou 2?** → fase 2 (MVP por botões já vende).
4. **Config de WhatsApp no core ou no serviço?** → **no core** (fonte da verdade,
   pro-gate, segredo cifrado); serviço só consome via `resolve`.

## 14. Riscos
- **Aprovação/verificação Meta + templates** levam tempo (gargalo externo).
- **Custo por conversa** — precisa entrar no preço do plano.
- **Anti-spam/opt-in** — violar regras da Meta/LGPD = bloqueio do número.
- **Acoplamento de contrato** — versionar o cliente do core pelo OpenAPI; mudanças
  de contrato no core devem passar pelos checks (`openapi:check`).

## 15. Referências
- WhatsApp Cloud API — https://developers.facebook.com/docs/whatsapp/cloud-api
- Message templates — https://developers.facebook.com/docs/whatsapp/message-templates
- Webhooks & assinatura — https://developers.facebook.com/docs/graph-api/webhooks
- Pricing por conversa — https://developers.facebook.com/docs/whatsapp/pricing
- Mensagens interativas / Flows — https://developers.facebook.com/docs/whatsapp/flows
