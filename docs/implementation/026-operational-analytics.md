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
