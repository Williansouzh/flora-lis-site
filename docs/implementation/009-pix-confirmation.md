# 009 — Confirmação segura de PIX

**Natureza:** RECOMMENDATION · **Decisões:** D-010

## Objetivo e problema

Garantir que gerar BR Code não marque pagamento como concluído e que confirmação manual seja autorizada/auditada.

## Impacto

- **Domínio:** Payments, Audit.
- **Entidades:** `PaymentIntent`, `PaymentTransaction`, `PaymentConfirmationEvidence`.
- **Banco:** transaction recebe source (`provider|manual`), actor, externalId e evidence metadata sanitizada.
- **APIs:** admin `POST /payments/intents/:id/confirm-manual`; manter webhook; checkout apenas inicia.
- **Eventos:** `payment.confirmed-manually`, `payment.paid`, `payment.reconciliation-required`.

## Migration

Classificar intents legados `pix_offline`; nenhum status é alterado automaticamente.

## Riscos, dependências e testes

- **Riscos:** fraude interna, confirmação duplicada, PII em evidência.
- **Dependências:** 008, 025 para permission final.
- **Testes:** RBAC provisório/admin; replay; paid já existente; trilha de auditoria; nenhum log com chave/payload.

## Ordem de implementação

1. invariantes. 2. comando manual. 3. webhook/provider. 4. projection Order. 5. alertas de reconciliação.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/payments/pix.service.ts`; `api/src/modules/orders/payment-initialization.service.ts`  
**Concept:** PIX atual  
**Evidence:** sistema gera BR Code offline e possui fallback; confirmação precisa ser distinguida da iniciação.
