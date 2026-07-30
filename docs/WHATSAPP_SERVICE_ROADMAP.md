# Microserviço de venda por WhatsApp

Canal de venda conversacional por WhatsApp, construído como **serviço separado**
do core (monólito Next+Nest). Ele orquestra a **conversa**; o core continua dono
de **produto, preço, estoque, pedido, pagamento e fiscal**. Nada de regra de
negócio duplicada.

## Por que microserviço (e não dentro do monólito)
- **Runtime diferente:** webhooks da Meta, sessão de conversa com estado, e
  (opcional) camada de IA/NLU — um perfil de carga e falha distinto do painel.
- **Deploy e escala independentes:** um canal novo/experimental não pode arriscar
  a estabilidade do checkout e do PDV. Escala sozinho no pico de conversas.
- **Isolamento de terceiros:** dependência da API da Meta (aprovações, limites,
  custo por conversa) fica contida fora do core.
- **Fronteira limpa:** força a reutilização da API do core em vez de atalhos.

## Fronteira (o que o serviço NÃO faz)
Não recalcula preço, não debita estoque, não cria cobrança nem emite nota. Ele
**chama a API do core** para isso. Assim o pedido do WhatsApp passa pelo MESMO
núcleo atômico (preço server-side + estoque + pagamento + fiscal) do site e do
PDV — consistência e fiscal "de graça".

## Arquitetura

```
Cliente ──WhatsApp──> [Meta Cloud API] ──webhook──> [WA Service] ──HTTP──> [Core API /api/v1]
                                             │  (sessão/estado: Redis)      (produtos, pedido,
                       templates aprovados <─┘   diálogo + IA opcional       pagamento, fiscal)
        notificações  <──────────────────────────────────────── outbox/webhook do core
```

- **WhatsApp Cloud API (Meta) — oficial.** Recomendado para SaaS: compliant,
  estável, com templates e catálogo. **Evitar bibliotecas não-oficiais** (ex.:
  Baileys) — risco de ban do número e violação de termos, inaceitável para vender
  em nome de lojas de clientes.
- **Componentes do serviço:**
  - *Webhook receiver* — recebe mensagens/eventos da Meta (verifica assinatura).
  - *Session store* — estado da conversa por contato (Redis; TTL).
  - *Dialog engine* — fluxo: saudação → catálogo → item/variação → carrinho →
    entrega/retirada → **link de pagamento** → confirmação.
  - *IA/NLU (opcional, fase 2)* — entender pedido em linguagem natural e
    recomendar (o core já usa Claude para copy; mesma credencial de plataforma).
- **Multi-tenant:** mapear `phone_number_id` (WABA da loja) → `tenantId`. Duas
  topologias: **número por loja** (recomendado — marca própria, isolamento) ou
  **número compartilhado** com roteamento (mais barato, menos white-label).

## Contrato core ↔ serviço
O core **já expõe** contrato OpenAPI versionado (`/api/v1`). O serviço consome:
- `GET /products` — catálogo da loja (escopado por tenant).
- `POST /orders` — cria o pedido (com `idempotencyKey`; reusa checkout, estoque,
  pagamento, fiscal). Login opcional → pedido de convidado, como já é hoje.
- Fluxo de pagamento (Pix/cartão via Mercado Pago) → o serviço recebe o
  **link/QR** e manda no chat.

**A adicionar no core (pequeno):**
1. Resolver tenant por `phone_number_id` (o WhatsApp da loja é config do tenant).
2. **Credencial de serviço** por tenant (JWT de serviço ou API key, escopado —
   nem admin, nem cliente) para o WA Service autenticar no core.
3. O serviço **assina o evento `order.status_changed`** (a outbox já existe) para
   notificar o cliente no WhatsApp ("pagamento confirmado", "saiu para entrega").

## Notificações proativas (regras da Meta)
Mensagens iniciadas pela loja fora da janela de 24h exigem **templates
aprovados** (confirmação de pedido, pagamento, status de entrega). Opt-in do
cliente é obrigatório (casa com a LGPD que já temos). Custo é **por conversa**
(tabela da Meta) — considerar no empacotamento.

## Multi-tenant, plano e segredos
- **Recurso do plano pro** (gate por `allowWhatsapp`/`allowPaymentGateway`-style).
- A loja conecta o WhatsApp (WABA/token) pelo painel; o token fica **cifrado**
  (reusa `SecretEncryptionService`, como o token do Mercado Pago).
- Onboarding: verificação de negócio na Meta é responsabilidade da loja
  (com nosso guia) — é o "gargalo externo", como o certificado no fiscal.

## Fases
1. **MVP** — número por loja; fluxo guiado (catálogo → carrinho → link de
   pagamento → pedido no core); notificação de status por template. Só pro.
2. **IA conversacional** — pedido em linguagem natural, recomendação, dúvidas
   frequentes; handoff para humano.
3. **Expansão de canal** — Instagram (mesma engine Meta), **carrinho abandonado
   no WhatsApp**, broadcast de campanhas (com opt-in), catálogo Meta sincronizado
   com o feed de produtos.

## Stack sugerida
Serviço Node/Nest (reusa o padrão e o SDK do core) OU um serviço enxuto dedicado;
Redis para sessão; fila para envio/retry (mesmo racional da outbox). Deploy como
um container à parte no mesmo Compose/host inicialmente, evoluindo para deploy
independente.

## Decisões a tomar
1. **Número por loja vs compartilhado?** → recomendo **por loja** (white-label);
   compartilhado como opção de entrada mais barata.
2. **Provider oficial (Cloud API) vs BSP (Twilio/360dialog/Gupshup)?** → começar
   direto na **Cloud API**; um BSP simplifica cobrança/aprovações se escalar.
3. **IA na fase 1 ou 2?** → fase 2 (o MVP guiado por botões já vende; NLU depois).

## Riscos
- **Aprovação/verificação Meta** e **templates** levam tempo (gargalo externo).
- **Custo por conversa** — modelar no preço do plano.
- **Anti-spam/opt-in** — regras da Meta + LGPD; violar = bloqueio do número.
