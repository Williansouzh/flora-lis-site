# ERPNext — análise arquitetural

Base: `/home/willian/Projects/open source stack/erpnext`. Parte da infraestrutura pertence ao Frappe e não está implementada neste repositório; conclusões sobre runtime são limitadas ao uso visível da API do framework.

## 1. Módulos de negócio + DocTypes metamodelados — INVESTIGATE

**WHAT — FACT:** accounts, selling, buying, stock, manufacturing e outros módulos organizam DocTypes. Cada DocType combina schema JSON, classe Python, client script, tests, reports e hooks de lifecycle.

**WHY — INFERENCE:** acelera criação de backoffice, formulários, permissões e documentos transacionais com convenções uniformes.

**TRADE-OFF — INFERENCE:** domínio fica ligado ao metamodelo/framework; classes grandes podem acumular validações e efeitos; refatoração fora do DocType é gradual.

**FLORALIST — RECOMMENDATION:** **INVESTIGATE** metadados declarativos para campos customizáveis e telas administrativas. **AVOID** substituir entities/modules Nest por um framework de DocTypes.

**Project:** ERPNext  
**Path:** `erpnext/<domínio>/doctype/<doctype>/{*.json,*.py,*.js}`  
**Concept:** modularidade, bounded contexts e persistence  
**Evidence:** estrutura repetida por DocType e módulos de domínio.

## 2. Lifecycle documental e controllers compartilhados — ADAPT

**WHAT — FACT:** documentos usam `validate`, `on_submit`, `on_cancel`; controllers como `AccountsController`, `SellingController` e `BuyingController` compartilham políticas. Serviços extraídos aparecem em `services/` nos domínios mais complexos.

**WHY — INFERENCE:** padroniza auditabilidade, submissão/cancelamento e efeitos de ledger/estoque.

**TRADE-OFF — INFERENCE:** herança e hooks implícitos dificultam rastrear fluxo completo; controllers base podem virar dependências amplas.

**FLORALIST — RECOMMENDATION:** **ADAPT** lifecycle explícito e documentos auditáveis para fiscal, caixa e estoque. **AVOID** herança profunda; preferir composition/application services.

**Project:** ERPNext  
**Path:** `erpnext/controllers`; `selling/doctype/sales_order/sales_order.py`; `accounts/doctype/payment_entry`; `stock/doctype/stock_entry/services`  
**Concept:** domain services e application services  
**Evidence:** lifecycle methods, controllers base e services extraídos.

## 3. Acesso Frappe ORM direto, sem repository uniforme — AVOID

**WHAT — FACT:** código usa `frappe.db`, `frappe.get_doc/get_all/get_value` diretamente em doctypes, services e reports; não há repository layer uniforme no app.

**WHY — INFERENCE:** maximiza produtividade e integração com metadata/permissions do Frappe.

**TRADE-OFF — INFERENCE:** acopla regra e consulta ao framework, dificulta mocks e torna dependency boundaries menos explícitas.

**FLORALIST — RECOMMENDATION:** **AVOID** acesso Mongoose direto espalhado. Preservar repositories e casos de uso definidos no ADR 0002.

**Project:** ERPNext  
**Path:** ocorrências de `frappe.db` em `erpnext/accounts`, `selling`, `buying`, `stock`; `erpnext/controllers`  
**Concept:** repositories e dependency boundaries  
**Evidence:** acesso ao banco distribuído.

## 4. Hooks e overrides como extensão — ADAPT

**WHAT — FACT:** `erpnext/hooks.py` registra `doc_events`, scheduler, permission conditions, overrides, portal routes e outras extensões. Whitelisted methods expõem funções via API Frappe.

**WHY — INFERENCE:** permite integrar módulos e customizações sem alterar cada classe base.

**TRADE-OFF — INFERENCE:** hooks globais criam comportamento implícito, ordem difícil de compreender e acoplamento temporal.

**FLORALIST — RECOMMENDATION:** **ADAPT** registry declarativo para subscribers/jobs; **AVOID** overrides globais de classes/métodos como mecanismo normal.

**Project:** ERPNext  
**Path:** `erpnext/hooks.py:339-530`; `permission_query_conditions`/`has_permission` em `hooks.py:312-321`; métodos `@frappe.whitelist`  
**Concept:** events, plugins, extensions e APIs  
**Evidence:** hooks centrais e endpoints whitelisted.

## 5. Scheduler/queue do Frappe — ADAPT

**WHAT — FACT:** `scheduler_events` registra rotinas horárias/diárias/semanais; operações pesadas usam `frappe.enqueue`.

**WHY — INFERENCE:** desacopla manutenção, reposting, conciliação e processamento em lote dos requests.

**TRADE-OFF — INFERENCE:** registry central cresce; jobs precisam ser idempotentes e observáveis; runtime real depende do Frappe/Redis fora deste repositório.

**FLORALIST — RECOMMENDATION:** **ADAPT** catálogo declarativo de jobs com ownership por módulo, sem concentrar toda lógica em um arquivo global.

**Project:** ERPNext  
**Path:** `erpnext/hooks.py:471-530`; ocorrências de `frappe.enqueue` em accounts/stock  
**Concept:** queues e workflows  
**Evidence:** schedules e enqueues explícitos.

## 6. Transações, savepoints e cancelamento documental — ADOPT

**WHAT — FACT:** fluxos usam transações Frappe, savepoints e rollback em operações parciais; submit/cancel reverte ou cria efeitos correspondentes em GL/stock ledgers.

**WHY — INFERENCE:** preserva consistência financeira/estoque e permite recuperar falhas em processamento de lotes.

**TRADE-OFF — INFERENCE:** cancelamento documental é mais pesado que delete/update; reposting pode ser caro e assíncrono.

**FLORALIST — RECOMMENDATION:** **ADOPT** append-only/auditabilidade e compensação para fiscal, caixa, estoque e pagamento; adaptar a Mongo transactions/CAS/outbox existentes.

**Project:** ERPNext  
**Path:** savepoints/rollback em purchase mappers, stock reports e opening invoice tool; `on_submit/on_cancel` nos documentos  
**Concept:** transactions e concurrency  
**Evidence:** savepoints e reversões explícitas.

## 7. Sites/companies/permissions não devem ser confundidos — INVESTIGATE

**WHAT — FACT:** o app usa contexto de site do Frappe, Company em documentos e permission query conditions/has_permission. A implementação de isolamento multi-site reside majoritariamente no Frappe, fora deste repo.

**WHY — INFERENCE:** site separa deployments/dados; Company modela entidade contábil; permissions filtram acesso.

**TRADE-OFF — INFERENCE:** múltiplas dimensões de escopo elevam complexidade; sem ler Frappe não é possível afirmar o grau de isolamento.

**FLORALIST — RECOMMENDATION:** **INVESTIGATE** apenas padrões de company/branch dentro do tenant. Manter `tenantId` e contexto atual como boundary de segurança.

**Project:** ERPNext  
**Path:** `erpnext/hooks.py:312-321`; fields Company nos doctypes; uso de `frappe.has_permission`  
**Concept:** multi-tenancy e authorization  
**Evidence:** permissions e Company explícitos; runtime multi-site externo.

## 8. Cache e observabilidade via Frappe — ADAPT

**WHAT — FACT:** código usa `frappe.cache`, cached values/docs, `frappe.logger`, `log_error` e health/reposting reports; implementação de cache/log reside no framework.

**WHY — INFERENCE:** reduz leituras de masters e centraliza diagnóstico de jobs/documentos.

**TRADE-OFF — INFERENCE:** invalidação de metadata/master é complexa e a observabilidade fica ligada ao framework.

**FLORALIST — RECOMMENDATION:** **ADAPT** cache de referência com invalidação explícita e error records para jobs. Preservar Sentry/métricas/log estruturado atuais.

**Project:** ERPNext  
**Path:** usos de `frappe.get_cached_value`, `frappe.cache`, `frappe.log_error`; stock ledger invariant/reposting reports  
**Concept:** caching e observability  
**Evidence:** APIs de cache/log e ferramentas operacionais.
