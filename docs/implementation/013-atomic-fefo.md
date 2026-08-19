# 013 — Alocação FEFO atômica

**Natureza:** RECOMMENDATION · **Decisões:** D-011

## Objetivo e problema

Substituir consumo de lote best-effort por alocação/consumo transacional, com erro explícito quando lotes utilizáveis não sustentam o saldo.

## Impacto

- **Domínio:** Inventory.
- **Entidades:** `StockLot`, `LotAllocation`, `StockReservation`, `StockMovement`.
- **Banco:** lotes passam a referenciar InventoryItem/location e version; allocation registra quantidade por lote.
- **APIs:** restock/adjust/loss migram internamente; nenhuma quebra imediata nos endpoints `/stock`.
- **Eventos:** `inventory.lot.allocated|consumed`, `inventory.allocation.failed`.

## Migration

Vincular lotes a InventoryItem/location; criar lote de abertura não perecível para saldo sem cobertura, explicitamente marcado como legado.

## Riscos, dependências e testes

- **Riscos:** transações longas, lote de abertura mascarar dados ruins, deadlock lógico.
- **Dependências:** 002, 010, 012.
- **Testes:** ordem FEFO; lote sem validade por último; corrida; rollback; partial allocation proibida; migração e invariantes.

## Ordem de implementação

1. versionar lotes. 2. planner determinístico. 3. persistência atômica. 4. integrar reserva/consumo. 5. remover caminho best-effort de novas operações.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock/stock-lot.repository.ts`; `stock.service.ts`; `schemas/stock-lot.schema.ts`  
**Concept:** FEFO atual  
**Evidence:** ordenação FEFO existe, mas comentários declaram consumo best-effort.

## Resultado da implementação

**FACT:** o consumo de lote deixou de ser best-effort e passou a ser transacional.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock-fefo.planner.ts`; `api/src/modules/stock/stock-allocation.service.ts`; `api/src/modules/stock/stock-lot.repository.ts`

**Concept:** alocação FEFO atômica

**Evidence:** um planner puro decide a ordem (validade mais próxima primeiro; lote sem validade por último; empate pelo mais antigo) e o serviço consome cada lote com compare-and-swap na `version`. Se qualquer lote for perdido para outra saída, o que já foi consumido é devolvido e o plano é refeito — **alocação parcial é proibida por contrato**. Cada consumo vira um `LotAllocation` com quantidade, custo e validade congelados.

Decisões de implementação:

- o planner é função pura: a regra floral virou algo testável, e não um efeito de quem chamou o repositório;
- a chave da alocação de venda é a mesma `sourceKey` do movimento (`order:{id}:sale:{i}`), então replay do worker não consome lote duas vezes;
- os métodos best-effort antigos (`findConsumableByProduct`, `consume`) foram **removidos** do repositório — não existe mais caminho silencioso;
- `LotAllocation` guarda `unitCost` e `expiresAt` do lote consumido: depois que o lote zera, o rastreio e o custo real continuam reconstruíveis (base do incremento 020).

**FACT:** falta de cobertura é erro explícito onde há gente para resolver, e alerta onde não há.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock.service.ts`

**Concept:** dois modos de falha

**Evidence:** perda e ajuste negativo são operados por uma pessoa: quando os lotes não cobrem a saída, o débito de estoque é **desfeito** e a operação é recusada com 409 dizendo quanto faltou. Venda já registrada é fato consumado: a saída entra no ledger, `inventory.allocation.failed` é publicado e `criticalFlows.stockBalance.allocationFailures` conta — derrubar a outbox de um pedido pago para sempre seria pior do que registrar a divergência.

- produto cadastrado com estoque inicial ganha lote de abertura na primeira operação, com a mesma marca do backfill: sem isso, a primeira venda ou perda de todo produto novo seria recusada por falta de lote;
- a reserva (012) e a alocação acontecem no mesmo ponto do fluxo: o consumo do hold e o consumo do lote são gravados na mesma transação da saída.

**FACT:** o backfill cobre o passado sem inventar recebimento.

**Project:** Floralist

**Path:** `api/src/database/migrations/0019-atomic-fefo.ts`

**Concept:** lote de abertura marcado

**Evidence:** a migration versiona todos os lotes, vincula os existentes ao item/local e cria um lote de abertura apenas para o saldo que **não** tinha cobertura. Esse lote nasce sem validade e com `isLegacyOpening: true` — ele afirma "havia estoque aqui", não "esta remessa chegou nesta data". Sem a marca, dado velho passaria a parecer recebimento real e contaminaria custo e rastreio.

### Limites preservados

- não há reserva de lote específico: o hold de 012 continua sendo por item/local, e alocação por job de montagem é o incremento 019;
- `Product.stock` continua sendo a verdade da disponibilidade até o 028;
- o alerta de vencimento e a listagem de lotes seguem com o mesmo contrato;
- nenhum lote é criado, fundido ou apagado fora do recebimento e da abertura.

### Verificação

- planner: ordem por validade, lote sem validade por último, empate pelo mais antigo, travessia de vários lotes, alocação parcial proibida, lote zerado e quantidade inválida ignorados, custo e validade carregados;
- serviço: consumo na ordem FEFO com CAS por lote, replay não reconsome, insuficiência não consome nada e publica falha, CAS perdido devolve o consumido e replaneja, disputa persistente termina como insuficiente e nunca parcial;
- `StockService`: venda sem cobertura não derruba o ledger; perda e ajuste sem cobertura são desfeitos e recusados;
- migration reexecutada: lote existente vinculado e versionado, abertura só para o que falta, saldo zero sem abertura;
- e2e com replica set: com dois lotes (o que vence depois recebido primeiro), a venda consome o que **vence antes**; perda acima da cobertura é recusada e o estoque continua intacto;
- base real do container: 140 lotes, 41 de abertura, nenhum lote sem item/local ou sem versão, e **nenhum saldo sem cobertura de lote**.

### Rollout e rollback

- executar `0019-atomic-fefo` antes de subir a aplicação nova — sem os lotes vinculados, toda saída seria recusada por falta de cobertura;
- acompanhar `criticalFlows.stockBalance.allocationFailures` na primeira semana: falha recorrente indica recebimento que não está sendo registrado;
- rollback da aplicação preserva lotes, alocações e versões; o caminho antigo não volta sozinho, então uma reversão precisa vir com a migration anterior ainda aplicada (ela é aditiva);
- lotes de abertura ficam identificáveis por `isLegacyOpening` para auditoria e correção posterior.
