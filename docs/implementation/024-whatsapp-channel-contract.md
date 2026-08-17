# 024 — Contrato do canal WhatsApp

**Natureza:** RECOMMENDATION · **Decisões:** D-021

## Objetivo e problema

Permitir conversa/handoff sem criar catálogo, preço ou pedido paralelos fora do core.

## Impacto

- **Domínio:** Communications, Sales, Customer.
- **Entidades:** `ConversationRef`, `ChannelIdentity`, `Cart/Quote/Order` apenas por referência.
- **Banco:** no core, IDs externos/tenant/consent/handoff; mensagens completas ficam no serviço autorizado conforme retenção definida.
- **APIs:** service-to-core versionadas para catalog search, availability, quote, order status e handoff; autenticação machine-to-machine.
- **Eventos:** `conversation.started|handed-off`, eventos de order/payment/fulfillment alimentam notifications.

## Migration

Nenhuma; integração inicia por tenants opt-in e feature flag.

## Riscos, dependências e testes

- **Riscos:** tenant spoofing, replay de webhook, PII, catálogo divergente.
- **Dependências:** 015-017, 023, auth/integrations existentes.
- **Testes:** assinatura/webhook; M2M scope; tenant; retry; handoff; nenhum write direto no banco; contract tests.

## Ordem de implementação

1. contratos read-only. 2. webhook/inbox. 3. conversation refs. 4. quote/order commands. 5. notifications/handoff.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `docs/WHATSAPP_SERVICE_DESIGN.md`; `api/src/modules/integrations`; `api/src/modules/orders`  
**Concept:** desenho de WhatsApp  
**Evidence:** documentação já define serviço separado e core multi-tenant; decisões exigem core como fonte de verdade.
