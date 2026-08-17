# Estratégia de produto

## Tese

**RECOMMENDATION:** posicionar o Floralist como sistema operacional de vendas florais com data prometida — da conversa e vitrine até compra, montagem e entrega — e não como construtor de loja genérico.

O wedge é: **“vender hoje o arranjo que a operação conseguirá montar e entregar na data certa, com margem conhecida.”**

## Problemas prioritários

| Prioridade | Problema | Produto |
|---|---|---|
| 1 | pedido chega por vários canais e se perde na operação | inbox comercial + Order único + timeline |
| 2 | disponibilidade real é incerta | cotação por data, receita, lote e capacidade |
| 3 | picos geram overbooking | slots, cutoffs, capacidade e calendário de ocasiões |
| 4 | montagem depende da memória do florista | receita flexível, pick list e AssemblyJob |
| 5 | substituição ocorre sem governança | política + aprovação + registro visual |
| 6 | perda corrói margem sem aparecer | lote, waste e margem após perda |
| 7 | PIX manual gera reconciliação frágil | intent/transaction, cobrança dinâmica e inbox de provider |
| 8 | compra é reativa | sugestão de compra baseada em demanda, estoque utilizável e lead time |

## Sequência de produto

### Onda 1 — Confiabilidade comercial

- IDs de variant; estados independentes; PaymentTransaction; fulfillment separado.
- promessa de entrega com zona/slot/cutoff; reserva curta no checkout.
- WhatsApp como canal do core, com handoff humano.
- métricas de promessa, pagamento e entrega.

### Onda 2 — Operação floral

- InventoryItem, receitas versionadas e substituição consentida.
- saldo derivado de ledger/lotes; FEFO transacional e reconciliação.
- AssemblyJob, pick list, consumo real e perdas.
- custom order convertido de briefing/orçamento para pedido.

### Onda 3 — Planejamento de picos

- calendário de ocasiões, capacidade por dia/turno e pré-venda.
- purchase suggestions, fornecedores e recebimento em lote.
- forecast simples e explicável; alertas de risco de falta/perda.

### Onda 4 — Escala

- filial/canal subordinados ao tenant; roteirização/integradores.
- price lists B2B, contratos recorrentes e eventos.
- APIs/webhooks públicos versionados; marketplace somente se houver demanda comprovada.

## WhatsApp e PIX

**RECOMMENDATION:** WhatsApp inicia ou retoma Cart/Quote/Order do core; não mantém catálogo próprio. Toda mensagem proativa passa por consentimento, template versionado, delivery attempt e correlação.

**RECOMMENDATION:** PIX copia-e-cola é iniciação; pagamento confirmado exige evento autenticado do provider ou confirmação manual com ator/evidência. Cobrança deve ter identificador correlacionável e expiração alinhada à reserva.

**FACT externo:** o Banco Central define QR Code Pix pelo padrão BR Code e trata iniciação e efetivação em manuais distintos. [Manual de Padrões para Iniciação do Pix](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)

## Métricas norteadoras

- `promise_success_rate`: entregue na data/janela prometida.
- `substitution_rate` e `% consentida antes da montagem`.
- `waste_cost_rate`: custo perdido / custo recebido.
- `gross_margin_after_waste` por produto, ocasião e canal.
- `availability_quote_to_order` e motivos de indisponibilidade.
- `payment_confirmation_time` e reconciliações pendentes.
- `assembly_lead_time`, retrabalho e capacidade utilizada.
- `on_time_delivery_rate` e tentativas por entrega.
- `custom_quote_acceptance_rate`.
- `whatsapp_assisted_conversion`, sem conteúdo/PII no evento.

## Guardrails

- Não lançar forecast antes de saldo/lote/reserva confiáveis.
- Não automatizar substituição antes de política e consentimento.
- Não vender slot sem capacidade e cutoff.
- Não medir receita sem custo real/perda quando a métrica alegar margem.
- Não empacotar capabilities avançadas por plano antes de validar valor operacional.

## Evidência do Floralist

**Project:** Floralist  
**Path:** `api/src/modules/{orders,stock,custom-orders,delivery-zones,payments,notifications,metrics}`; `docs/WHATSAPP_SERVICE_DESIGN.md`  
**Concept:** ativos atuais  
**Evidence:** o produto já cobre pedido, PIX, lote/FEFO/perda, zonas, custom order, notificações e métricas; a estratégia conecta esses ativos em uma promessa floral única.
