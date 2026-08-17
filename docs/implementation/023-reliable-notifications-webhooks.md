# 023 — Entregas confiáveis de notificações e webhooks

**Natureza:** RECOMMENDATION · **Decisões:** D-008, D-022

## Objetivo e problema

Persistir template version, tentativa, provider response sanitizada, retry e DLQ para cada mensagem/integração.

## Impacto

- **Domínio:** Communications, Integrations.
- **Entidades:** `Notification`, `TemplateVersion`, `DeliveryAttempt`, `WebhookSubscription`.
- **Banco:** novas coleções tenant-scoped, idempotency/event IDs, nextAttemptAt/lease/DLQ.
- **APIs:** admin de templates e delivery logs; webhook subscriptions somente interno inicialmente.
- **Eventos:** consome eventos do core; emite `notification.delivered|failed`, `webhook.delivered|dead-lettered`.

## Migration

Cadastrar templates default versionados a partir de settings; não backfill de e-mails já enviados.

## Riscos, dependências e testes

- **Riscos:** mensagem duplicada, segredo exposto, retry storm, SSRF em webhook.
- **Dependências:** outbox atual; 007 para padrão idempotente.
- **Testes:** lease concorrente; retry/backoff/DLQ; assinatura; SSRF allow/deny; redaction; template snapshot; tenant.

## Ordem de implementação

1. notification/attempt. 2. worker. 3. templates. 4. delivery log. 5. webhook transport/assinatura.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/notifications`; `api/src/modules/outbox`; `api/src/modules/settings/schemas/settings.schema.ts`  
**Concept:** comunicação atual  
**Evidence:** há channels e templates configuráveis, mas não delivery attempts/webhook subscriptions persistidos observados.
