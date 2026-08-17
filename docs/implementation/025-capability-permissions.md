# 025 — Permissões por capability/action

**Natureza:** RECOMMENDATION · **Decisões:** D-002, D-024

## Objetivo e problema

Substituir decisões novas baseadas apenas em papel amplo por capabilities explícitas e escopo opcional de filial.

## Impacto

- **Domínio:** Tenancy & Access.
- **Entidades:** `Role`, `PermissionGrant`, `AdminUser`.
- **Banco:** grants tenant-scoped; seed de roles atuais para capabilities equivalentes.
- **APIs:** decorators/guard; endpoints de equipe passam a ler/escrever grants; contratos antigos continuam durante transição.
- **Eventos:** `access.role.updated`, `access.permission-granted|revoked`.

## Migration

Mapear roles atuais para matriz default; negar apenas capabilities novas até validação do backfill; migration idempotente.

## Riscos, dependências e testes

- **Riscos:** lockout, privilege escalation, branch bypass.
- **Dependências:** nenhuma; consumers de 009/014/018-024 adotam depois.
- **Testes:** matriz endpoint×capability; tenant/branch; deny default; superadmin/impersonation; migration; audit.

## Ordem de implementação

1. catálogo de capabilities. 2. grants. 3. backfill. 4. guard/decorator. 5. migrar endpoints por módulo.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/common/guards/roles.guard.ts`; `api/src/modules/users`; `api/src/modules/auth`  
**Concept:** autorização atual  
**Evidence:** existem roles guard, users e auth globais; capability grants não foram observados.
