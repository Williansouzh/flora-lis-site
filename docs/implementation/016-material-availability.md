# 016 — Cotação de disponibilidade material

**Natureza:** RECOMMENDATION · **Decisões:** D-013

## Objetivo e problema

Calcular se uma variant simples/composta pode ser produzida para uma data, sem reservar ainda.

## Impacto

- **Domínio:** Inventory, Floral Design.
- **Entidades:** `AvailabilityQuote`, `CompositionVersion`, `StockLot`, `StockBalance`.
- **Banco:** coleção TTL para quotes ou cache persistente; guardar inputs/version hashes e reasons.
- **APIs:** `POST /availability/quote` com variant, quantity, targetDate.
- **Eventos:** apenas `availability.quote.failed` para diagnóstico; não emitir evento para toda leitura por padrão.

## Migration

Nenhuma; variant sem composição usa InventoryItem linked como finished good.

## Riscos, dependências e testes

- **Riscos:** quote stale, explosão combinatória de alternativas, custo de consulta.
- **Dependências:** 003, 010, 013.
- **Testes:** simple/composite; validade mínima; FEFO; quantidade; quote TTL; sem mutação; isolamento tenant.

## Ordem de implementação

1. avaliador puro. 2. query de lotes/saldo. 3. reasons. 4. persistir hash/TTL. 5. performance budget.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock`; `api/src/modules/products`  
**Concept:** disponibilidade atual  
**Evidence:** disponibilidade deriva do saldo de Product; não considera receita nem data do lote.

## Resultado da implementação

**FACT:** o Floralist responde se uma variação pode ser produzida para uma data, sem reservar nada.

**Project:** Floralist

**Path:** `api/src/modules/availability/availability.evaluator.ts`; `api/src/modules/availability/availability.service.ts`

**Concept:** `availability-quote/v1`

**Evidence:** `POST /availability/quote` recebe variação, quantidade e data e devolve `available`, `maxQuantity`, faltas por material e motivos (`available`, `missing_material`, `insufficient_material`, `expired_lots`, `no_requirements`). O avaliador é função pura: recebe o que a receita exige e o que o estoque oferece, e nenhuma linha dele toca no banco.

Decisões de implementação:

- variação **composta** usa a receita publicada; variação **simples** usa o item de estoque vinculado — o avaliador recebe os dois como a mesma lista de materiais e não precisa saber a diferença;
- a **perda esperada** entra na necessidade por unidade: cotar sem ela é prometer o que a bancada não entrega;
- a oferta de cada material é o MENOR entre saldo livre (`onHand - reserved`) e o que os lotes ainda conseguem entregar sem vencer antes da data — saldo com lote vencido não entrega nada (regra floral 4);
- grupo flexível se satisfaz com UMA alternativa; qual delas será usada, e se o comprador precisa consentir, é decisão do incremento 021;
- linha opcional não bloqueia produção;
- receita vazia **não** é disponibilidade infinita: responde indisponível com motivo próprio.

**FACT:** cotar não segura estoque.

**Project:** Floralist

**Path:** `api/src/modules/availability/schemas/availability-quote.schema.ts`

**Concept:** leitura registrada e descartável

**Evidence:** a cotação é persistida com a versão da composição avaliada, os motivos e um TTL de uma hora; nenhuma reserva é criada. Uma cotação que reservasse transformaria cada consulta de vitrine em estoque preso. Guardar a versão da receita é o que torna uma resposta antiga reconhecível como antiga — receita republicada muda o que é possível produzir.

**FACT:** só a recusa vira evento.

**Project:** Floralist

**Path:** `api/src/modules/availability/availability.service.ts`; `api/src/modules/outbox`

**Concept:** `availability.quote.failed`

**Evidence:** cotação bem-sucedida não publica nada. Publicar toda leitura encheria a outbox de ruído e esconderia exatamente o caso que interessa: o pedido que a loja não conseguiu atender.

### Limites preservados

- a cotação não reserva, não consome lote e não cria movimento;
- não há escolha de alternativa dentro do grupo flexível (incremento 021) nem alocação por job de montagem (019);
- a vida útil mínima usada é conservadora: o lote precisa não vencer antes da data prometida. Uma folga configurável por item fica para quando houver caso real;
- a vitrine ainda não consome o endpoint;
- nenhum backfill: cotação do passado não precisa existir.

### Verificação

- avaliador: variação simples, receita composta limitada pelo material mais escasso, quantidade acima do possível com faltas detalhadas, material ausente distinto de material escasso, lote vencido derrubando disponibilidade, perda esperada na conta, linha opcional não bloqueante, grupo flexível satisfeito por uma alternativa e recusado quando nenhuma cobre, receita vazia e saldo negativo;
- serviço: receita publicada avaliada com perda embutida, consulta de lotes no fim do dia prometido, variação simples pelo item vinculado, recusa sem receita nem vínculo, composição ativa sem versão publicada, evento apenas na recusa, data inválida;
- migration reexecutada com TTL de 1h e índice de lotes por validade;
- e2e com replica set: sem vínculo a cotação dá 404; com vínculo e 4 unidades, 2 são possíveis e 9 não são (com `shortages`); **o saldo continua intacto depois da cotação**;
- container: endpoint público respondendo.

### Rollout e rollback

- executar `0022-availability-quote` antes de subir a aplicação nova;
- o endpoint é aditivo: nenhum fluxo existente passa a depender dele (o checkout só usará no incremento 017);
- rollback da aplicação não perde nada — as cotações expiram sozinhas em uma hora;
- acompanhar `availability.quote.failed` por variação para descobrir onde a loja está perdendo venda por material.
