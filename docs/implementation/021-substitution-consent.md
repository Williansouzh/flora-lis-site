# 021 — Política e consentimento de substituição

**Natureza:** RECOMMENDATION · **Decisões:** D-015

## Objetivo e problema

Impedir troca floral silenciosa e permitir alternativas controladas por aparência, custo e consentimento.

## Impacto

- **Domínio:** Floral Design, Sales, Production.
- **Entidades:** `SubstitutionPolicy`, `SubstitutionOption`, `CustomerConsent`, `OrderResolution`.
- **Banco:** policy versionada; Order snapshot de escolha (`exact|preapproved|ask_me`); resolução referencia itens/lotes.
- **APIs:** produto/checkout coletam opção; admin propõe/aplica; endpoint público autenticado por token aprova/rejeita.
- **Eventos:** `substitution.proposed|approved|rejected|applied`.

## Migration

Pedidos antigos assumem `ask_me`; não autorizar automaticamente. Composições sem policy são exact.

## Riscos, dependências e testes

- **Riscos:** token exposto, aprovação tardia, substituto mais caro, comunicação perdida.
- **Dependências:** 003, 006, 019. A tarefa 023 é dependência apenas do rollout de mensagens confiáveis, não do núcleo de policy/consentimento.
- **Testes:** policy/version; token/expiry; idempotência; limites de custo; audit; nenhum apply sem consentimento válido.

## Ordem de implementação

1. policy. 2. snapshot checkout. 3. proposta. 4. aprovação. 5. aplicação/OrderResolution.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `order-resolution.service.ts`  
**Concept:** substituição atual  
**Evidence:** OrderResolution já registra substitution append-only; não existe policy/consentimento anterior à aplicação.
