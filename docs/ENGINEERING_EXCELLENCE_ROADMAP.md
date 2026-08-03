# Roadmap de excelência técnica — qualidade, performance e segurança

**Projeto:** Flora & Lis  
**Data de referência:** 1º de agosto de 2026  
**Horizonte sugerido:** 16 semanas, seguido de melhoria contínua  
**Escopo:** frontend Next.js/BFF, API NestJS, MongoDB, Redis, CI/CD e operação em produção

## 1. Objetivo

> **Estado de execução:** controles implementados, baselines verificadas e
> pendências externas estão registrados em
> [`ENGINEERING_EXCELLENCE_IMPLEMENTATION.md`](./ENGINEERING_EXCELLENCE_IMPLEMENTATION.md).

Este documento define o plano para elevar a plataforma Flora & Lis a um nível
de engenharia compatível com um SaaS multi-tenant que processa pedidos,
pagamentos, estoque, dados pessoais e rotinas administrativas críticas.

O objetivo não é somente aumentar métricas isoladas, como cobertura de testes
ou pontuação de performance. O objetivo é criar garantias verificáveis de que:

- alterações não quebram invariantes financeiros ou transacionais;
- uma loja nunca acessa ou interfere nos dados de outra;
- falhas são detectadas, diagnosticadas e recuperadas rapidamente;
- o custo e a latência crescem de forma previsível com o volume;
- segurança é aplicada em profundidade, sem depender de um único controle;
- a base continua evolutiva apesar do crescimento funcional.

## 2. Estado atual resumido

A arquitetura já possui fundamentos importantes: BFF server-side, API
versionada, escopo multi-tenant, transações, ledger de estoque, outbox,
migrations, OpenAPI, CI com análise de segurança, Playwright, axe, Sentry e
Core Web Vitals.

Na verificação local de 1º de agosto de 2026:

- lint e type-check do frontend passaram;
- build e lint da API passaram;
- 18 suítes e 80 testes unitários da API passaram;
- cobertura global da API ficou em 18,35% de statements, 9,07% de branches,
  11,73% de functions e 18,35% de lines;
- módulos críticos, incluindo autenticação, checkout, webhook de pagamento,
  reembolso, outbox, estoque e isolamento multi-tenant, ainda possuem áreas
  relevantes sem testes unitários diretos;
- há componentes e serviços com mais de 500 linhas e 91 arquivos client-side;
- controles externos como CSP em modo enforce, restore drills, MFA resistente
  a phishing e dashboards operacionais dependem de conclusão em produção.

Esses números são uma linha de base, não uma meta final nem uma avaliação
isolada da qualidade do produto.

## 3. Princípios de execução

1. **Risco antes de volume.** Cobrir primeiro dinheiro, estoque, identidade,
   privacidade e tenant isolation.
2. **Invariantes antes de implementação.** Testes devem proteger resultados de
   negócio, e não reproduzir detalhes internos frágeis.
3. **Performance medida.** Nenhuma otimização será aceita apenas por intuição;
   deve existir baseline, mudança, resultado e ausência de regressão.
4. **Segurança fail-closed.** Configurações críticas inválidas devem impedir o
   boot ou o deploy, em vez de reduzir silenciosamente a proteção.
5. **Mudanças incrementais.** Refatorações devem preservar comportamento,
   contratos e deployabilidade em cada etapa.
6. **Automação como evidência.** Critérios importantes devem estar no CI,
   readiness, dashboards ou testes reprodutíveis.
7. **Observabilidade com privacidade.** Logs e métricas precisam permitir
   investigação sem expor tokens, credenciais ou PII desnecessária.

## 4. Indicadores e metas

As metas devem ser confirmadas com tráfego representativo em staging e depois
reavaliadas trimestralmente.

| Dimensão | Indicador | Baseline | Meta inicial |
| --- | --- | ---: | ---: |
| Qualidade | Cobertura de branches da API | 9,07% | >= 35% global e >= 75% nos módulos críticos |
| Qualidade | Cobertura do frontend | não consolidada | >= 60% em hooks/regras críticas |
| Qualidade | Flaky rate do CI | não consolidada | < 1% em janela de 30 dias |
| Qualidade | Tempo de feedback do CI em PR | medir | p95 < 15 min |
| Performance | LCP da vitrine no p75 móvel | medir em produção | <= 2,5 s |
| Performance | INP da vitrine no p75 | medir em produção | <= 200 ms |
| Performance | CLS da vitrine no p75 | medir em produção | <= 0,1 |
| Performance | Latência da API | medir por rota | p95 < 300 ms em leitura e < 800 ms no checkout, sem contar provedor externo |
| Performance | Taxa de queries lentas | medir | < 1% acima do limite definido |
| Segurança | Achados críticos/altos vencidos | medir | 0 |
| Segurança | CSP | report-only | enforce após período monitorado |
| Segurança | MFA privilegiado | e-mail | TOTP/WebAuthn obrigatório |
| Resiliência | RPO/RTO | validar | definidos e comprovados por restore drill |
| Operação | MTTD/MTTR | medir | tendência trimestral decrescente |

## 5. Prioridade 1 — testes orientados a risco e invariantes

### 5.1 Problema

A quantidade atual de testes é pequena diante da superfície funcional. A
cobertura global também é influenciada por schemas e arquivos declarativos;
portanto, apenas elevar o percentual pode gerar falsa segurança. O principal
déficit é a ausência de garantias automatizadas nos fluxos capazes de causar
perda financeira, vazamento multi-tenant ou inconsistência operacional.

### 5.2 Arquitetura de testes desejada

- **Testes unitários:** regras puras, máquinas de estado, políticas, cálculo e
  validação de invariantes.
- **Testes de integração:** service + MongoDB replica set + Redis quando a
  semântica depender de transação, lock, índice ou concorrência.
- **Testes de contrato:** compatibilidade entre OpenAPI, BFF e API.
- **Testes E2E:** poucas jornadas completas de alto valor em navegador e API.
- **Testes de resiliência:** reprocessamento, timeout, retry, duplicidade,
  concorrência e indisponibilidade parcial.

### 5.3 Plano de implementação

#### Etapa 1 — taxonomia de risco e harness de testes

- Classificar endpoints e serviços em criticidade C0 a C3.
- Considerar C0: autenticação privilegiada, checkout, pagamento, webhook,
  reembolso, estoque, caixa, privacidade e tenant isolation.
- Criar builders/factories determinísticos para tenant, usuário, produto,
  lote, pedido, pagamento e evento de webhook.
- Padronizar clock injetável, IDs previsíveis e mocks somente nas fronteiras
  externas.
- Disponibilizar MongoDB replica set descartável para integração transacional.
- Criar helpers para executar duas ou mais operações concorrentes e validar o
  estado persistido final.

#### Etapa 2 — matriz de invariantes C0

Implementar pelo menos os seguintes cenários:

| Domínio | Invariante mínima |
| --- | --- |
| Tenant | Um tenant não lê, altera, agrega ou remove dados de outro, mesmo com `tenantId` malicioso no payload |
| Checkout | Total, desconto, frete e itens são recalculados no servidor |
| Estoque | Duas compras concorrentes nunca produzem venda acima da disponibilidade |
| Estoque | FEFO consome lotes na ordem correta e mantém ledger reconciliável |
| Pagamento | O mesmo webhook pode ser recebido N vezes com um único efeito financeiro |
| Pedido | Transições inválidas são rejeitadas e transições válidas deixam trilha de auditoria |
| Reembolso | Soma reembolsada nunca excede captura e retry não duplica operação |
| Caixa/PDV | Venda, movimento e estoque permanecem consistentes em falha parcial |
| Autenticação | OTP, reset e impersonação são de uso único e consumo atômico |
| Privacidade | Exportação respeita o titular e exclusão aplica política de retenção/anonimização |
| Outbox | Retry, crash e execução concorrente não duplicam efeitos observáveis |

#### Etapa 3 — testes de frontend

- Adotar Vitest e Testing Library.
- Testar hooks de cupom, CEP, carrinho e estados do checkout.
- Testar validação, prevenção de duplo envio e recuperação de erro.
- Testar visibilidade baseada em papel/plano sem usar snapshot como garantia
  principal.
- Reservar Playwright para cadastro, onboarding, compra, acompanhamento,
  login administrativo, pedido, PDV e customização da vitrine.

#### Etapa 4 — gates incrementais

- Publicar cobertura por pacote e por módulo em todo pull request.
- Começar impedindo redução da cobertura total.
- Definir threshold próprio para C0, inicialmente 60% de branches e depois 75%.
- Criar orçamento de tempo para testes e identificar as suítes mais lentas.
- Colocar testes instáveis em quarentena temporária com owner e prazo; nunca
  apenas repetir até passar indefinidamente.

### 5.4 Critérios de aceite

- Toda regra C0 possui testes de sucesso, recusa, concorrência e retry quando
  aplicável.
- Nenhum merge reduz cobertura dos módulos críticos.
- Testes demonstram atomicidade usando replica set real, não somente mocks.
- Flaky rate inferior a 1% por 30 dias.
- Falha identifica domínio e invariante quebrada sem depender de investigação
  manual extensa.

## 6. Prioridade 2 — arquitetura de código e redução de complexidade

### 6.1 Problema

Componentes, controllers, repositories e services muito grandes acumulam
orquestração, estado, apresentação, acesso a dados e regras. O impacto aparece
em revisões arriscadas, testes lentos, conflitos de merge, client bundles
maiores e dificuldade de atribuir ownership.

### 6.2 Modelo arquitetural desejado

- Controllers e Route Handlers validam, autorizam e delegam.
- Casos de uso coordenam uma operação de negócio explícita.
- Serviços de domínio expressam políticas e invariantes sem dependência de UI.
- Repositories encapsulam persistência sem decidir regra de negócio.
- Integrações externas ficam atrás de ports/adapters tipados.
- Componentes de página orquestram; componentes menores apresentam.
- Hooks concentram interação e estado cliente; funções puras concentram regra.
- Server Components são o padrão e `use client` é uma decisão localizada.

### 6.3 Plano de implementação

#### Etapa 1 — mapa de complexidade

- Medir complexidade ciclomática, dependências, tamanho, churn e frequência de
  defeitos por arquivo.
- Priorizar arquivos grandes com alto churn, não somente quantidade de linhas.
- Registrar boundaries permitidos entre `app`, `components`, `lib`, domínio e
  infraestrutura.
- Adicionar verificação de ciclos e imports proibidos no CI.

#### Etapa 2 — backend

- Dividir `tenants.controller.ts` por contexto: lifecycle, domínio, plano,
  plataforma, privacidade e impersonação.
- Separar `tenants.service.ts` em casos de uso com transações explícitas.
- Fatiar `orders.repository.ts` por escrita transacional, consulta, resolução e
  reconciliação.
- Remover decisões de negócio dos repositories.
- Tornar contratos de integração explícitos para pagamento, e-mail, storage,
  fiscal e IA.
- Definir erros de domínio estáveis e mapeá-los para HTTP em uma única camada.

#### Etapa 3 — frontend

- Dividir `layout-pickers`, `campaigns-manager`, `onboarding-wizard`,
  `checkout-form`, `platform-manager` e `appearance-manager` em container,
  hooks, schema, seções e componentes de apresentação.
- Evitar stores globais para estado estritamente local.
- Revisar os 91 arquivos client-side e reduzir a fronteira de hidratação.
- Carregar módulos administrativos pesados por rota ou interação.
- Centralizar estados padrão de loading, erro, vazio, confirmação e retry.

#### Etapa 4 — governança

- Criar ADR para mudanças arquiteturais relevantes.
- Definir owners por domínio C0.
- Introduzir checklist de PR para contrato, tenant, autorização, transação,
  observabilidade, acessibilidade e impacto no bundle.
- Trabalhar com refatoração oportunística e lotes pequenos; evitar uma
  reescrita horizontal de toda a aplicação.

### 6.4 Critérios de aceite

- Nenhuma mudança de comportamento público sem teste ou versão de contrato.
- Redução mensurável de complexidade e dependências nos hotspots escolhidos.
- Componentes críticos podem ser testados sem renderizar páginas inteiras.
- Casos de uso C0 deixam clara a fronteira transacional.
- Novos ciclos de dependência são bloqueados pelo CI.

## 7. Prioridade 3 — performance de frontend e experiência percebida

### 7.1 Problema

Sem baseline por dispositivo, rota e tenant, otimizações podem melhorar um
teste sintético e piorar o usuário real. A quantidade de componentes cliente,
imagens configuráveis, dashboards e dependências visuais aumenta o risco de
hidratação excessiva e regressão de Core Web Vitals.

### 7.2 Plano de implementação

#### Etapa 1 — baseline RUM e laboratório

- Consolidar LCP, INP, CLS, TTFB e taxa de erro por rota, dispositivo, conexão,
  tenant, release e template.
- Excluir PII e usar amostragem controlada.
- Executar Lighthouse CI nas rotas públicas representativas.
- Manter o budget de bundle e dividi-lo por rota/chunk, não apenas total.
- Definir uma baseline móvel com CPU e rede limitadas.

#### Etapa 2 — JavaScript e hidratação

- Auditar cada `use client` e mover fetch/renderização estática para Server
  Components quando possível.
- Usar dynamic import para editores, gráficos, drag-and-drop e modais pesados.
- Evitar hidratar conteúdo abaixo da dobra sem interação imediata.
- Inspecionar duplicação de bibliotecas, barrel imports e dependências pouco
  tree-shakeable.
- Garantir que animações respeitem `prefers-reduced-motion` e não bloqueiem a
  thread principal.

#### Etapa 3 — imagens, fontes e cache

- Definir dimensões e `sizes` corretos para evitar download excessivo e CLS.
- Priorizar somente a imagem candidata a LCP.
- Confirmar cache imutável para imagens normalizadas no CDN.
- Aplicar limites de dimensões, peso e quantidade por tenant.
- Subsetar e fazer self-host das fontes essenciais; reduzir variações.
- Revisar TTL e estratégia de revalidação de catálogo, configurações e páginas.

#### Etapa 4 — checkout e painel

- Remover chamadas em cascata e prebuscar apenas dados previsíveis.
- Usar atualização otimista somente onde houver rollback claro.
- Virtualizar tabelas apenas após medição demonstrar necessidade.
- Paginar e filtrar no servidor conjuntos administrativos grandes.
- Evitar re-renderizações globais do carrinho e formulários extensos.
- Preservar rascunho e impedir submissões duplicadas.

### 7.3 Critérios de aceite

- Core Web Vitals dentro das metas no p75 real por 28 dias.
- Nenhuma rota pública excede o budget de JavaScript definido.
- Redução comprovada de bytes, long tasks ou tempo de hidratação nos hotspots.
- Métricas são comparáveis por release e permitem rollback baseado em dados.
- Otimizações mantêm acessibilidade e comportamento funcional.

## 8. Prioridade 4 — performance, concorrência e escala da API

### 8.1 Problema

MongoDB, transações, agregações, rate limiting, outbox e integrações externas
precisam ser avaliados sob carga realista. Índices existentes não garantem que
consultas importantes usem planos eficientes nem que a arquitetura preserve
latência durante picos.

### 8.2 Plano de implementação

#### Etapa 1 — instrumentação

- Medir latência, throughput, erro, timeout e uso de pool por rota.
- Instrumentar chamadas a MongoDB, Redis, Mercado Pago, SMTP, S3 e serviços
  fiscais com tracing distribuído.
- Separar tempo interno de tempo de provedor externo.
- Definir slow-query threshold e capturar shape da query sem PII.

#### Etapa 2 — banco e índices

- Executar `explain("executionStats")` em staging com volume representativo.
- Revisar índices por tenant, filtro, ordenação e cardinalidade.
- Detectar collection scans, sorts em memória e over-fetching.
- Projetar somente campos necessários e aplicar paginação por cursor quando a
  paginação por offset deixar de ser adequada.
- Criar teste de performance para migrations e backfills.

#### Etapa 3 — carga e concorrência

- Criar perfis para vitrine, busca, checkout, webhook, PDV, importação e painel.
- Testar pico de campanha, webhook duplicado e múltiplos caixas por tenant.
- Validar limites do pool, lock contention, retry transacional e backpressure.
- Executar soak test para detectar vazamento de memória, handles e degradação.
- Estabelecer capacidade segura por réplica e gatilhos de escala.

#### Etapa 4 — assíncrono e cache

- Mover trabalho não essencial à resposta para outbox/fila.
- Definir idempotency key, retry com jitter, dead-letter e replay auditável.
- Usar cache apenas com ownership e invalidação documentados.
- Impedir cache cross-tenant por construção das chaves.
- Definir comportamento degradado quando Redis ou fornecedor estiver
  indisponível.

### 8.3 Critérios de aceite

- Planos das queries críticas registrados antes/depois e sem collection scan
  não justificado.
- SLOs aprovados sob carga representativa com margem de capacidade.
- Retries e filas não causam duplicidade financeira.
- Sistema degrada de forma conhecida sob falha de Redis ou fornecedor.
- Runbook contém limites, dashboards e procedimento de mitigação.

## 9. Prioridade 5 — segurança de aplicação e identidade

### 9.1 Objetivo

Concluir a remediação técnica já iniciada e transformar controles importantes
em propriedades continuamente verificadas.

### 9.2 Plano de implementação

#### Identidade e sessão

- Adotar TOTP ou WebAuthn para admins e tornar obrigatório para master e
  superadmin.
- Gerar recovery codes com hash, uso único e trilha de auditoria.
- Revisar TTL, rotação, revogação e escopo de JWTs e cookies.
- Exigir step-up authentication para PIX, integrações, equipe, domínio,
  exclusão de tenant e impersonação.
- Alertar login anômalo e alterações sensíveis.

#### Autorização e multi-tenancy

- Criar testes negativos por endpoint e papel.
- Garantir que tenant e identidade venham de contexto autenticado, nunca do
  payload como fonte de autoridade.
- Avaliar permissões granulares por capacidade para reduzir dependência de
  papéis amplos.
- Registrar impersonação, limitar duração e exibir sessão de suporte na UI.

#### Browser e conteúdo

- Manter CSP em report-only durante período controlado, corrigir violações e
  promover para enforce.
- Adicionar testes automatizados de headers nas rotas públicas, autenticadas e
  sensíveis.
- Centralizar serialização segura de JSON-LD e escaping de HTML/e-mail.
- Aplicar `no-store` e `no-referrer` onde houver sessão, token ou PII.

#### Entrada, upload e integrações

- Aplicar limites de body, cardinalidade, dimensões, tempo e frequência.
- Manter reencodificação de imagens e avaliar malware scanning conforme tipos
  aceitos evoluírem.
- Validar protocolo, host e resolução de destino para integrações configuráveis
  a fim de reduzir SSRF.
- Verificar assinatura, timestamp, replay e idempotência de webhooks.

#### Supply chain

- Manter Actions fixadas por SHA, SBOM e scan de imagens.
- Fixar imagens operacionais por digest com processo automatizado de update.
- Adotar política de atualização de dependências e SLA por severidade.
- Avaliar assinatura/verificação de proveniência das imagens publicadas.

### 9.3 Critérios de aceite

- MFA forte obrigatório para perfis privilegiados.
- CSP enforce sem violações críticas conhecidas.
- Matriz de autorização e tenant isolation coberta automaticamente.
- Zero vulnerabilidade crítica/alta vencida em dependências ou imagens.
- Toda ação sensível gera evento de auditoria pesquisável e protegido contra
  alteração pelo usuário da loja.

## 10. Prioridade 6 — infraestrutura, dados e recuperação

### 10.1 Plano de implementação

- Usar MongoDB Atlas com usuário exclusivo, privilégio mínimo, TLS, allowlist,
  auditoria e credenciais fora de imagens/configuração versionada.
- Armazenar segredos em serviço gerenciado com rotação e auditoria de acesso.
- Definir RPO/RTO por domínio e criticidade.
- Habilitar backup/PITR e executar restore drill periódico em ambiente isolado.
- Validar consistência entre MongoDB, objetos no S3 e eventos externos após
  restauração.
- Definir retenção, descarte e legal hold conforme decisão jurídica LGPD.
- Restringir egress e segmentar redes por função.
- Criar readiness que considere dependências essenciais sem retirar todas as
  réplicas por uma falha degradável.
- Documentar rollback de aplicação, forward-fix de migration e recuperação de
  fila/outbox.

### 10.2 Critérios de aceite

- Restore drill comprova RPO/RTO e produz relatório com evidências.
- Segredos críticos possuem owner, prazo e processo testado de rotação.
- Falha de uma réplica ou zona não interrompe a operação além do SLO aceito.
- Procedimentos podem ser executados por pessoa de plantão que não escreveu o
  componente.

## 11. Prioridade 7 — CI/CD, observabilidade e operação

### 11.1 CI/CD

- Alinhar comandos locais e CI, inclusive `--max-warnings=0` na API.
- Publicar cobertura, bundle, Lighthouse e resultados E2E por pull request.
- Executar smoke test autenticado e público após deploy.
- Fazer deploy e rollback pela referência imutável da imagem.
- Testar compatibilidade de migrations com estratégia expand/contract.
- Adotar ambientes efêmeros para mudanças de alto risco quando o custo permitir.

### 11.2 Observabilidade

Criar dashboards e alertas para:

- conversão e erro do checkout;
- pagamentos pendentes, divergentes e webhooks falhos;
- pedidos presos em estados transitórios;
- estoque negativo, perdas e divergência de ledger;
- backlog, idade, retry e dead-letter de outbox/filas;
- latência e erro por rota, tenant, release e provedor;
- login, lockout, MFA e ações administrativas sensíveis;
- consumo de storage, conexões, CPU, memória e pool do banco;
- Core Web Vitals e erro JavaScript por rota/template.

Padronizar campos de correlação como `requestId`, `traceId`, `tenantId`,
`orderId`, `eventId` e `release`, aplicando redaction a tokens, cookies,
segredos e PII.

### 11.3 Critérios de aceite

- Todo alerta tem owner, severidade, runbook e ação concreta.
- Alertas são exercitados por game day e não geram ruído recorrente ignorado.
- É possível seguir checkout/pagamento do browser à API e ao provedor por
  correlação, respeitando privacidade.
- Deploy interrompe automaticamente diante de smoke test crítico falho.

## 12. Sequência de execução sugerida

### Fase 0 — preparação e baseline — semanas 1 e 2

- Nomear owners de qualidade, performance, segurança e domínios C0.
- Consolidar baselines de cobertura, CI, Core Web Vitals, API e banco.
- Criar matriz de risco e invariantes.
- Definir SLOs provisórios e classificação de incidentes.
- Abrir ADRs para estratégia de testes, boundaries e MFA.

**Saída:** métricas confiáveis, backlog ordenado e responsabilidades definidas.

### Fase 1 — proteção dos fluxos críticos — semanas 3 a 6

- Criar harness transacional e factories.
- Cobrir tenant isolation, checkout, estoque, pagamento, webhook e auth.
- Adicionar cobertura diferencial no CI.
- Instrumentar rotas e integrações C0.
- Implementar smoke tests pós-deploy.

**Saída:** principais invariantes protegidas e falhas críticas observáveis.

### Fase 2 — segurança e recuperação — semanas 7 a 10

- Implantar MFA forte e step-up.
- Promover CSP após análise dos relatórios.
- Executar pentest/DAST autenticado.
- Configurar secrets gerenciados e rotação.
- Realizar primeiro restore drill documentado.

**Saída:** controles privilegiados, recuperação e browser hardening comprovados.

### Fase 3 — performance e arquitetura — semanas 11 a 14

- Refatorar hotspots em lotes pequenos e cobertos por testes.
- Reduzir hidratação e chunks pesados.
- Revisar queries com `explain` e volume representativo.
- Executar testes de carga, concorrência e soak.
- Corrigir gargalos medidos e atualizar budgets.

**Saída:** capacidade, latência e complexidade sob controle mensurável.

### Fase 4 — consolidação — semanas 15 e 16

- Executar game day de pagamento, Redis, banco e fornecedor externo.
- Revisar SLOs e thresholds com dados reais.
- Eliminar alertas sem ação e testes instáveis.
- Atualizar runbooks, ADRs e treinamento de plantão.
- Produzir relatório final de riscos residuais e próximo ciclo trimestral.

**Saída:** operação treinada e roadmap contínuo baseado em evidências.

## 13. Priorização objetiva do backlog

Cada item deve receber uma pontuação:

`prioridade = (impacto × probabilidade × alcance × detectabilidade) / esforço`

Dar peso adicional quando o item envolver dinheiro, dados pessoais, privilégio,
isolamento multi-tenant ou irreversibilidade. Trabalho cosmético não deve
deslocar controles C0 ainda ausentes.

## 14. Definition of Done para mudanças de alto nível

Uma mudança relevante só está concluída quando:

- comportamento e invariantes estão documentados;
- testes proporcionais ao risco foram adicionados;
- autorização e escopo de tenant foram revisados;
- impacto de performance foi medido quando aplicável;
- logs, métricas e tracing permitem diagnosticar falha;
- dados sensíveis são minimizados e protegidos;
- migrations são compatíveis com rollout/rollback planejado;
- documentação e runbook foram atualizados;
- critérios de acessibilidade foram verificados no frontend;
- CI, smoke test e observabilidade confirmam o resultado após deploy.

## 15. Riscos de execução

| Risco | Mitigação |
| --- | --- |
| Buscar cobertura alta com testes frágeis | Medir cobertura por risco e testar invariantes |
| Grande refatoração interromper entregas | Lotes verticais pequenos com comportamento preservado |
| Otimização sem ganho real | Baseline e RUM antes/depois |
| Alertas excessivos | Exigir owner, runbook e ação para cada alerta |
| Segurança degradar por configuração | Validação fail-closed no boot/deploy |
| Testes de carga afetarem produção | Ambiente isolado e dados sintéticos |
| Restore existir apenas no papel | Drills recorrentes com evidência e tempo medido |
| Roadmap virar projeto paralelo | Incorporar gates e DoD ao fluxo normal de desenvolvimento |

## 16. Resultado esperado

Ao final do ciclo, a plataforma deve possuir garantias automatizadas sobre seus
fluxos financeiros e multi-tenant, capacidade conhecida, frontend medido por
experiência real, identidade privilegiada fortalecida, recuperação comprovada
e operação baseada em SLOs. O sucesso será a redução do risco por mudança e do
tempo entre falha, detecção e recuperação — não apenas o aumento do número de
testes ou documentos.
