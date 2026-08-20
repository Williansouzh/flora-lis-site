# 022 — Orçamentos versionados para pedidos personalizados

**Natureza:** RECOMMENDATION · **Decisões:** D-018

## Objetivo e problema

Evoluir briefing em orçamento aprovável e convertível uma única vez em composição/order.

## Impacto

- **Domínio:** Floral Design, Sales.
- **Entidades:** `CustomDesignRequest`, `Quote`, `QuoteVersion`, `CompositionTemplate`, `Order`.
- **Banco:** quotes/version append-only, status/expiry/token e `convertedOrderId` único.
- **APIs:** `/custom-orders/:id/quotes`, publish/accept/reject/convert; preservar CRUD atual.
- **Eventos:** `custom-quote.published|accepted|rejected|expired|converted`.

## Migration

Converter `quotedPrice` atual em QuoteVersion legado apenas quando presente; status original é preservado.

## Riscos, dependências e testes

- **Riscos:** conversão dupla, quote aceita após expirar, alteração de briefing.
- **Dependências:** 003, 005, 006, 017.
- **Testes:** versionamento; token; expiry; conversion idempotente; snapshot; migration.

## Ordem de implementação

1. Quote/version. 2. publish. 3. customer acceptance. 4. recipe draft. 5. conversion checkout/order.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/custom-orders/schemas/custom-order-request.schema.ts`; `custom-orders.service.ts`  
**Concept:** custom order atual  
**Evidence:** request já possui briefing, status e quotedPrice, mas não versão/aprovação/conversão formal.

## Resultado da implementação

**FACT:** o orçamento de pedido personalizado passou a ter versão, prazo e resposta do cliente.

**Project:** Floralist

**Path:** `api/src/modules/custom-orders/schemas/custom-quote.schema.ts`; `api/src/modules/custom-orders/custom-quotes.service.ts`

**Concept:** `CustomQuote` versionado

**Evidence:** cada revisão vira um documento novo (`draft → published → accepted | rejected | expired → converted`), com total congelado na publicação e validade própria. Rascunho ainda pode ser corrigido; **versão publicada não muda mais** — reescrevê-la apagaria a proposta que gerou a resposta do cliente.

Decisões de implementação:

- o token de resposta volta **uma única vez** na publicação e o banco guarda só o hash, como no consentimento de substituição;
- orçamento vencido **expira** quando alguém tenta responder fora do prazo, e uma varredura horária fecha os que ninguém tocou: preço de flor não vale para sempre;
- o CRUD atual de solicitações continua igual — `quotedPrice` segue lá, e o versionamento vive ao lado.

**FACT:** um orçamento vira um pedido só.

**Project:** Floralist

**Path:** `api/src/modules/custom-orders/custom-quotes.repository.ts`

**Concept:** conversão única

**Evidence:** converter é uma escrita condicional em `accepted` **e** `convertedOrderId: null`, reforçada por índice único parcial sobre o pedido convertido. Dois cliques não viram duas vendas, e converter antes do aceite é recusado com o estado atual na mensagem.

Decisão relevante: a conversão **liga** o orçamento aceito ao pedido criado pelo fluxo normal (balcão ou checkout), em vez de fabricar um pedido a partir do orçamento. Um pedido personalizado não tem produto de catálogo, e inventar um SKU fantasma para fechar a venda sujaria o catálogo com item que ninguém vende. A garantia que o incremento entrega é a **unicidade**, não um novo caminho de criação de pedido.

**FACT:** o preço que já estava orçado virou versão 1, sem reabrir nada.

**Project:** Floralist

**Path:** `api/src/database/migrations/0028-custom-quotes.ts`

**Concept:** importação conservadora

**Evidence:** a migration cria uma versão legada **apenas** quando há `quotedPrice`, traduzindo o status original (`quoted → published`, `approved → accepted`, `rejected → rejected`) e sem token — orçamento antigo foi combinado fora do sistema. Solicitação sem preço não vira orçamento vazio, e o status da solicitação continua exatamente o que era.

### Limites preservados

- não há geração de receita (`CompositionTemplate`) a partir do orçamento: template exige uma variante vendável (incrementos 001/003), e um briefing personalizado não tem uma — criar uma seria inventar produto no catálogo;
- o envio do link ao cliente fica com o incremento 023;
- o orçamento não reserva estoque nem material;
- não há desconto, parcelamento ou cobrança a partir do orçamento: quem cobra é o fluxo de pedido.

### Verificação

- serviço: versão nova a cada revisão com total calculado, orçamento sem item recusado, versão publicada imutável, token devolvido uma vez e guardado em hash, reenvio recusado, aceite com token correto, token errado recusado, resposta tardia expira, orçamento já respondido não muda, conversão do aceito, segunda conversão recusada, conversão sem aceite recusada, pedido inválido barrado antes de tocar no orçamento;
- migration reexecutada: importa só quem tem preço, preserva status, unicidade de versão e de pedido convertido;
- e2e com replica set: rascunho → correção → envio (token) → tentativa de alterar publicado (409) → conversão antes do aceite (409) → token errado (400) → aceite do cliente → conversão → segunda conversão (409); orçar exige autenticação e responder é público;
- container: migration aplicada, nenhuma solicitação com preço nesta base (zero importados), rota admin protegida.

### Rollout e rollback

- executar `0028-custom-quotes` antes de subir a aplicação nova;
- o fluxo é opt-in: quem continuar usando `quotedPrice` na tela atual não é afetado;
- rollback da aplicação preserva as versões — o `quotedPrice` original nunca foi apagado;
- acompanhar `custom-quote.expired` por loja: vencimento recorrente é orçamento demorando a ser respondido, não cliente sem interesse.
