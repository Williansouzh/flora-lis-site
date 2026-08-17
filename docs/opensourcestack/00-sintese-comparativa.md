# Síntese comparativa

## Mapa de ideias

| Tema | Evidência mais forte | Leitura para o Floralist |
|---|---|---|
| Workflow | Medusa separa `createWorkflow`, steps e compensação | Operações que cruzam estoque, pagamento e pedido devem ter etapas explícitas e rollback/compensação definido |
| Estado | Vendure mantém `Order.state`, `active` e `orderPlacedAt`, com transições governadas por state machine | Estados de pedido, caixa e fidelidade devem ser explícitos; não depender apenas de flags dispersas |
| Contexto comercial | Vendure associa canal a moeda, idioma, impostos, frete, catálogo e estoque | O contexto da loja/filial deve entrar no contrato das operações, mesmo que o Floralist comece single-store |
| Pagamento | Saleor modela pagamento e transações separadamente e aceita vários métodos por pedido | Captura, estorno, idempotência e webhook devem ser tratados como fatos financeiros independentes do status visual do pedido |
| Operação/ERP | ERPNext liga documentos por submissão/cancelamento, validações e rotinas agendadas | Fiscal, estoque e financeiro precisam de trilha documental e jobs operacionais, não apenas endpoints CRUD |

## FACTS importantes

### FACT — há quatro estilos arquiteturais distintos

**Project:** Medusa; Saleor; Vendure; ERPNext  
**Path:** respectivamente `package.json`, `pyproject.toml`, `packages/core/src`, `erpnext/hooks.py`  
**Concept:** arquitetura  
**Evidence:** Medusa declara monorepo com módulos, plugins, core e admin em workspaces (`medusa/package.json:4-19`); Saleor declara Python/Django/GraphQL e dependências de Celery/Redis (`saleor/pyproject.toml:6-12`, dependências); Vendure organiza `packages/core`, `packages/common`, plugins e dashboard; ERPNext registra `doc_events`, `scheduler_events` e doctypes em hooks (`erpnext/hooks.py:368-388`, `497-527`).

### INFERENCE — não existe um único padrão de commerce que sirva integralmente ao Floralist

**Project:** conjunto das fontes  
**Path:** caminhos acima  
**Concept:** trade-off arquitetural  
**Evidence:** os projetos priorizam extensibilidade modular (Medusa/Vendure), API headless e integração (Saleor) ou consistência documental ampla (ERPNext). Isso sugere combinar padrões por bounded context, sem importar a arquitetura inteira de um projeto.

### RECOMMENDATION — adotar um núcleo operacional pequeno com contratos explícitos

**Project:** Floralist  
**Path:** `api/src`, `app/api` e `docs`  
**Concept:** direção técnica  
**Evidence:** recomendação baseada nos contrastes acima: manter módulos de catálogo, pedido, estoque, caixa, pagamento e fidelidade separados; documentar invariantes e eventos; introduzir workflows somente onde houver efeitos externos ou compensação necessária.

## Oportunidades priorizadas

1. Formalizar a máquina de estados de pedido e caixa.
2. Separar intenção de pagamento, captura, estorno e eventos recebidos do gateway.
3. Criar um contrato de evento/outbox para integrações e notificações.
4. Modelar estoque reservado versus disponível antes de ampliar omnichannel.
5. Preservar documentos imutáveis ou auditáveis para fiscal/financeiro.

Os cinco itens acima são **RECOMMENDATION**, não funcionalidades comprovadas nas fontes nem no Floralist.
