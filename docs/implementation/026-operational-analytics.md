# 026 — Projections analíticas operacionais

**Natureza:** RECOMMENDATION · **Decisões:** D-025

## Objetivo e problema

Medir promessa, substituição, perda, margem real, montagem e entrega sem consultar agregados transacionais nem enviar PII.

## Impacto

- **Domínio:** Analytics.
- **Entidades:** eventos versionados e projections diárias por tenant/product/occasion/channel.
- **Banco:** novas projections para promise, waste, margin, assembly e delivery; cursor idempotente por eventId.
- **APIs:** ampliar `GET /metrics` com endpoints/read models específicos; não misturar payload operacional bruto.
- **Eventos:** consome order/payment/inventory/assembly/fulfillment; nenhum evento contém mensagem, endereço ou contato.

## Migration

Backfill limitado a métricas deriváveis de orders/movements; métricas sem fatos confiáveis começam na data de ativação.

## Riscos, dependências e testes

- **Riscos:** definição inconsistente, dupla contagem, PII, custo de rebuild.
- **Dependências:** 006, 008, 020, 018; pode entregar projections à medida que eventos surgem.
- **Testes:** replay/rebuild; event duplicate; timezone; fórmulas; ausência de PII; performance e tenant.

## Ordem de implementação

1. schemas/taxonomia. 2. consumer idempotente. 3. uma projection por vez. 4. backfill. 5. dashboards/alertas.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/metrics`; `docs/METRICS_TAXONOMY.md`  
**Concept:** analytics atual  
**Evidence:** já existem funil e queries de vendas/estoque; novas métricas dependem dos fatos propostos.

## Resultado da implementação

**FACT:** promessa, perda, margem, montagem e entrega viraram números diários por loja.

**Project:** Floralist

**Path:** `api/src/modules/analytics/operational-metrics.taxonomy.ts`; `api/src/modules/analytics/schemas/operational-daily.schema.ts`

**Concept:** projections diárias

**Evidence:** cada métrica é um bucket por **dia local da loja** (America/Sao_Paulo — o dia em que a florista trabalhou, não o dia UTC), com contadores aditivos e uma dimensão categórica. Três regras sustentam o resto:

- **taxa nenhuma é guardada.** Percentual e razão são calculados na leitura, para que um dia recalculado nunca contradiga uma taxa gravada em outro;
- **o que não está na taxonomia não é gravado.** Contador fora da lista da métrica é descartado, e zero não vira documento;
- **sem PII.** A dimensão é motivo da perda ou método de entrega — nunca cliente, endereço ou contato.

**FACT:** o mesmo evento não é contado duas vezes, e um evento perdido é recuperável.

**Project:** Floralist

**Path:** `api/src/modules/analytics/schemas/projection-cursor.schema.ts`; `api/src/modules/analytics/analytics-projection.service.ts`

**Concept:** cursor por evento

**Evidence:** o cursor (único por loja + chave do evento) é gravado **antes** de somar. A ordem é deliberada: perder um contador é um erro que a reconstrução conserta; contar duas vezes é um erro silencioso que ninguém percebe olhando o número. A retenção do cursor é a mesma da outbox (30 dias) — passado isso nada é reentregue e não há o que proteger.

A projeção roda dentro do worker da outbox e **nunca derruba o processamento**: número de painel não pode segurar efeito de negócio.

**FACT:** quando o número parece errado, o dia é refeito — não corrigido.

**Project:** Floralist

**Path:** `api/src/modules/analytics/analytics-projection.service.ts`

**Concept:** reconstrução a partir dos fatos

**Evidence:** `POST /analytics/rebuild` recalcula até 90 dias a partir dos fatos datados (pedidos, perdas, consumos, promessas e a trilha de transições), substituindo o dia inteiro. Uma varredura noturna (04:30) refaz os **últimos 3 dias** de cada loja, sob lock de cron.

É essa reconstrução que reconcilia o que o incremental aproxima: a venda entra no dia em que aconteceu e o incremental **não volta atrás** quando o pedido é cancelado depois; a reconstrução lê os pedidos e desconta os cancelados. Por isso ela é a autoridade — e nunca sobe. As fórmulas são as mesmas nos dois caminhos, porque duas definições da mesma métrica é como um painel passa a discordar de si mesmo.

**FACT:** dois eventos ganharam campos para que a medição não precise consultar o pedido.

**Project:** Floralist

**Path:** `api/src/modules/orders/order-snapshot.service.ts`; `api/src/modules/fulfillment/fulfillment.service.ts`

**Concept:** payloads suficientes

**Evidence:** `order.placed` passou a carregar `total` e `origin` (é o evento que **PDV e vitrine** emitem, então a margem inclui a venda de balcão), e `fulfillment.*` passou a carregar `dispatchedAt`/`deliveredAt`. Ambos são acréscimos sem PII, e sem eles medir margem ou pontualidade exigiria abrir o pedido a cada evento.

### Limites preservados

- a migration **não calcula nada**: as séries começam vazias e o histórico vem de `POST /analytics/rebuild`. Recalcular na migração exigiria reescrever cada fórmula em código de migração — a segunda definição que o incremento pede para evitar;
- não há recorte por produto, ocasião ou canal. A dimensão existe no modelo, mas só recebe valores com consumidor hoje (motivo da perda, método da promessa); abrir por produto multiplicaria os documentos diários sem ninguém para ler;
- `promise.accepted` e `promise.expired` são datados por `updatedAt` na reconstrução: a promessa muda de estado uma única vez e nunca mais é tocada, então esse é o momento da decisão;
- montagem e entrega não têm dimensão por método: a trilha de transições não guarda o método, e inventar um recorte que a reconstrução não reproduz criaria divergência entre os dois caminhos;
- `GET /metrics` continua como estava — nada do funil ou dos KPIs atuais mudou;
- não há alerta, dashboard nem exportação: o incremento entrega os números e o contrato de leitura.

### Verificação

- taxonomia: contador fora da métrica é descartado, zero e valor inválido não viram contador, margem = receita − material − perda com ticket médio, pontualidade só considera o que foi entregue, taxa sem denominador é **nula** (não zero), e 02:30 UTC ainda é o dia anterior em São Paulo;
- projeção: perda soma na métrica de perdas **e** no custo da margem, evento repetido não conta de novo, venda entra com valor e sem PII, entrega no dia prometido é pontual e depois dele é atraso, entrega **sem** promessa não vira pontualidade inventada, `assembly.started` mapeia o estado `assembling`, evento sem projeção nem reserva cursor, a reconstrução refaz cinco métricas por dia e a série soma o período;
- migration reexecutada: índices criados, nenhuma série calculada, evento duplicado recusado por loja (mas a mesma chave cabe em outra loja) e TTL de 30 dias;
- e2e com replica set: a venda alimenta a margem do dia e **nem o e-mail nem o nome do comprador** aparecem na resposta; devolver os eventos à fila e drenar de novo **não** altera o total; a reconstrução é idempotente e nunca sobe acima do incremental; o catálogo declara contadores e dimensão; as rotas exigem autenticação;
- container: migration aplicada, índice único no lugar, zero buckets e zero cursores (nada retroativo), rota protegida (401) e o pipeline da reconstrução conferido direto no banco real.

### Rollout e rollback

- executar `0032-operational-analytics` antes de subir a aplicação nova;
- depois do deploy, rodar `POST /analytics/rebuild {"days": 90}` por loja para preencher o histórico derivável; o que não tiver fato datado começa na data de ativação;
- rollback da aplicação para de projetar e preserva os buckets; subir de novo e reconstruir os dias do intervalo devolve os números corretos;
- acompanhar a diferença entre o incremental e a reconstrução do mesmo dia: divergência crescente que não seja explicada por cancelamento é sinal de evento não projetado — e o log do worker aponta qual.
