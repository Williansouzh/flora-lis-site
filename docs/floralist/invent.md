# INVENT — capacidades nativas do domínio floral

Estas decisões não são cópias dos projetos estudados. São **RECOMMENDATION** derivadas das lacunas encontradas e do domínio do Floralist.

## Capabilities a inventar

| Capability | Modelo proposto | Valor de produto |
|---|---|---|
| Floral composition | `CompositionTemplate` + `RecipeLine` + tolerâncias | transforma buquê/arranjo em produto produzível, não apenas SKU |
| Ingredient | flor, folhagem, embalagem, vaso, fita e cartão como `InventoryItem` | custo, disponibilidade e consumo reais |
| Substitution policy | alternativas por grupo botânico/cor/forma/faixa de custo e consentimento | mantém promessa visual sem improviso invisível |
| Date availability | `AvailabilityQuote`/ATP floral | promete somente o que pode ser montado e entregue na data |
| Perishability | lote com validade comercial, qualidade, recebimento e condição | FEFO ajustado à realidade de flores, não só data de vencimento |
| Assembly | `AssemblyJob`, pick list, alocação de lotes, yield e conclusão | fila de produção e rastreabilidade por pedido |
| Waste | `WasteRecord` com causa, lote, quantidade e custo | reduz perda e melhora compra/margem |
| Delivery promise | slot, zona, capacidade, cutoff, fee e calendário | evita overbooking em Dia das Mães/Namorados/Finados |
| Custom design | pedido → briefing → orçamento versionado → aprovação → receita → order | converte trabalho artesanal em fluxo comercial auditável |
| Occasion intelligence | calendário local, lead time, forecast e metas de pré-venda | antecipa compra, montagem e logística dos picos |
| Light procurement | sugestão de compra, fornecedor, pedido e recebimento por lote | fecha o ciclo de disponibilidade sem construir ERP inteiro |
| Conversational selling | sessão WhatsApp com carrinho/quote referenciado no core e handoff humano | canal rápido sem duplicar verdade comercial |
| Floral profitability | margem após consumo real, substituição e perda | mostra quais produtos e ocasiões realmente dão lucro |

## FEFO floral

**INFERENCE:** data de validade isolada é insuficiente: espécies, estágio de abertura, temperatura, tempo de transporte e qualidade alteram a vida útil comercial.

**RECOMMENDATION:** selecionar lote por um `usabilityScore` determinístico: elegibilidade para a data do evento, validade mínima após entrega, qualidade, FEFO e custo de descarte. O algoritmo deve ser explicável; machine learning não é requisito inicial.

## Disponibilidade por data

**RECOMMENDATION:** calcular:

`disponível = lotes utilizáveis + recebimentos confirmados - reservas - consumo de produção`, limitado por capacidade de montagem e slot de entrega.

A resposta deve separar:

- `AVAILABLE`: promessa firme;
- `AVAILABLE_WITH_SUBSTITUTION`: requer política/consentimento;
- `MADE_TO_ORDER`: depende de compra ou produção planejada;
- `UNAVAILABLE`: nenhum plano seguro atende a data.

## Evidências e limites

**FACT:** os quatro projetos pesquisados cobrem commerce/estoque; somente ERPNext apresenta compra/manufatura ampla, e nenhum deles modela composição floral, seleção por vida útil para uma data de entrega ou consentimento de substituição como núcleo observado.

**Project:** Medusa; Vendure; Saleor; ERPNext  
**Path:** `docs/domain/*.md`; `docs/workflows/*.md`  
**Concept:** lacuna do domínio floral  
**Evidence:** há Product/Variant/Stock/Fulfillment e, no ERPNext, Purchase/Manufacturing; os conceitos florais acima não aparecem como modelos comprovados no recorte.

**Project:** Floralist  
**Path:** `api/src/modules/stock`; `api/src/modules/custom-orders`; `api/src/modules/orders/schemas/order.schema.ts`  
**Concept:** sementes existentes  
**Evidence:** já existem lotes/FEFO/perdas, pedidos personalizados, entrega agendada e resolução por substituição; faltam receita, produção, promessa e consentimento conectados.

## Referências externas

**FACT externo:** o padrão GS1 relaciona dados de validade e movimentos a visão de on-hand/available-to-promise e FEFO. [GS1 retail systems playbook](https://ref.gs1.org/sme-guidance/2d-retail-systems-playbook/1.0.1/)

**FACT externo:** estudos de pós-colheita mostram que espécie, temperatura e duração de armazenamento afetam vida de vaso; portanto, validade é uma aproximação operacional, não uma propriedade universal. [FAO AGRIS — cut flowers](https://agris.fao.org/search/en/providers/122436/records/675ac6060ce2cede71d10a0d)
