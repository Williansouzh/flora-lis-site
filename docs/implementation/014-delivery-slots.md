# 014 — Slots, capacidade, cutoff e blackout

**Natureza:** RECOMMENDATION · **Decisões:** D-017

## Objetivo e problema

Impedir overbooking de montagem/entrega, especialmente em datas comemorativas.

## Impacto

- **Domínio:** Fulfillment.
- **Entidades:** `DeliveryCapacityRule`, `DeliverySlot`, `SlotReservation`.
- **Banco:** novas coleções tenant/zone/date/window, capacity/reserved/version; regras recorrentes e overrides.
- **APIs:** admin CRUD `/delivery-capacity`; storefront `GET /delivery-slots?date=&zipCode=`.
- **Eventos:** `delivery.slot.reserved|released|capacity-changed`, `delivery.blackout.created`.

## Migration

Criar regras default “unlimited” para preservar comportamento; exigir configuração somente por feature flag.

## Riscos, dependências e testes

- **Riscos:** timezone, DST, capacidade negativa, regra sobreposta.
- **Dependências:** delivery-zones existente; 007 para CAS padrão.
- **Testes:** timezone do tenant; cutoff; blackout; concorrência; overlap; fallback legado.

## Ordem de implementação

1. regras/calendário. 2. query slots. 3. reserva CAS. 4. admin. 5. feature flag por tenant.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/delivery-zones`; `api/src/modules/orders/schemas/order.schema.ts`  
**Concept:** entrega atual  
**Evidence:** existem zona, deliveryDate e janela; não há capacidade persistida observada.

## Resultado da implementação

**FACT:** a loja consegue limitar entregas por data, janela e zona, e o checkout respeita o limite.

**Project:** Floralist

**Path:** `api/src/modules/delivery-capacity/schemas`; `api/src/modules/delivery-capacity/delivery-capacity.service.ts`; `api/src/modules/orders/checkout.service.ts`

**Concept:** capacidade com CAS

**Evidence:** `DeliveryCapacityRule` guarda regras recorrentes (dia da semana), overrides de data e blackouts; `DeliverySlot` materializa data/janela/zona com `capacity`, `reserved` e `version`; `SlotReservation` liga o pedido à vaga. O checkout toma a vaga na MESMA transação do pedido, com compare-and-swap que exige versão esperada **e** vaga livre — dois pedidos simultâneos no último horário de Dia das Mães não passam juntos.

Decisões de implementação:

- **ausência de regra é ilimitado**: a loja que nunca configurou capacidade continua vendendo exatamente como antes, e habilitar o controle é cadastrar a primeira regra. É a feature flag por tenant que o incremento pedia, sem uma flag global que ninguém sabe se está ligada;
- por isso a migration **não** cria regras "unlimited": encher o banco de linhas dizendo "continue como estava" daria a impressão de controle ligado onde não há;
- a precedência é determinística (blackout > override de data > recorrente; depois janela, depois zona, depois atualização mais recente) — véspera de data comemorativa não pode depender de qual regra foi cadastrada primeiro;
- a recusa no checkout é **dura** (409), diferente do saldo projetado: prometer entrega que a operação não cumpre é pior do que perder a venda;
- mudar a regra não reescreve slot já materializado: a capacidade combinada com quem já comprou é a que vale.

**FACT:** o cálculo de prazo usa o relógio da loja, não o do servidor.

**Project:** Floralist

**Path:** `api/src/modules/delivery-capacity/delivery-windows.ts`

**Concept:** cutoff e fuso

**Evidence:** as janelas têm hora de início no fuso da loja (manhã 08h, tarde 13h, noite 18h) e o corte é contado para trás a partir dela. O offset é consultado no próprio dia via `Intl`, então mudança de horário de verão é respeitada em vez de assumida, e o dia da semana é derivado de componentes de data puros — não escorrega um dia por causa de UTC. A plataforma é brasileira (PIX, CEP, pt-BR), então o fuso é constante em vez de mais um campo de configuração preenchido errado.

**FACT:** vaga não fica presa em pedido cancelado.

**Project:** Floralist

**Path:** `api/src/modules/orders/order-status.service.ts`; `api/src/modules/delivery-capacity/delivery-capacity.repository.ts`

**Concept:** liberação

**Evidence:** o cancelamento devolve a vaga na mesma transação da transição de estado. Sair de `held` é escrita condicional: quem perde a corrida não devolve a vaga duas vezes. Diferente da reserva de estoque, a de entrega **não expira** — quem comprou tem o horário até o pedido ser cancelado, e devolver a vaga de um pedido vivo seria prometer duas entregas para o mesmo horário.

### Limites preservados

- janela de entrega continua opcional no checkout: pedido sem janela escolhida não consome vaga (tornar obrigatória é mudança de contrato da vitrine, fora deste incremento);
- retirada não consome capacidade de entrega;
- não há capacidade de montagem — isso é o AssemblyJob do incremento 019;
- não há promessa versionada por pedido: é o incremento 015 (`DeliveryPromise`);
- a vitrine ainda não exibe as janelas; o endpoint público existe e está documentado no OpenAPI.

### Verificação

- resolver: sem regra é ilimitado; recorrente vale para o dia da semana; override de data vence a recorrente; blackout vence tudo; janela vence dia inteiro; zona desempata; regra de outra zona/janela/dia não se aplica; regra inativa é ignorada; empate resolve pela mais recente;
- calendário: data impossível recusada, dia da semana correto, início de janela no fuso da loja, corte contado para trás inclusive atravessando a data;
- serviço: vaga tomada com CAS na sessão do pedido, sem regra não há reserva, blackout e prazo vencido recusam antes de tocar no slot, janela lotada recusa e devolve a reserva aberta, replay não toma segunda vaga, cancelamento devolve a vaga uma única vez;
- migration reexecutada: índices criados, nenhuma regra criada, unicidade de slot por loja;
- e2e com replica set: sem regra a janela é ilimitada; com capacidade 1 o segundo pedido recebe 409; cancelar devolve a vaga e o próximo pedido passa; blackout fecha a data na vitrine; configuração exige autenticação;
- container: `GET /delivery-slots` responde público com capacidade ilimitada e cutoff correto (08h de São Paulo = 11:00Z), `GET /delivery-capacity` exige token.

### Rollout e rollback

- executar `0020-delivery-capacity` antes de subir a aplicação nova;
- nada muda para nenhuma loja até a primeira regra ser cadastrada — o rollout é por loja, no ritmo de quem configura;
- para reverter, basta desativar as regras (`isActive: false`): a capacidade volta a ser ilimitada sem apagar histórico de slots e reservas;
- acompanhar os eventos `delivery.slot.reserved|released` e a taxa de 409 no checkout ao configurar datas comemorativas.
