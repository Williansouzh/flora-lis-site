# Implementação do roadmap de excelência técnica

Atualizado em 2026-08-03. Este registro separa controles entregues no
repositório de resultados que ainda precisam de tempo, tráfego ou
infraestrutura externa. A fonte de objetivos continua sendo
[`ENGINEERING_EXCELLENCE_ROADMAP.md`](./ENGINEERING_EXCELLENCE_ROADMAP.md).

## Entregue neste ciclo local

- Vitest, Testing Library, jsdom e cobertura V8 no frontend;
- 11 testes dos hooks de cupom/CEP e schemas de checkout, cobrindo cálculo
  server-side, recusa, falha de rede, deduplicação e validações condicionais;
- gate inicial de 60% no escopo crítico do frontend;
- gate do restante da API (20,2/9,3/12/20,1), separado dos thresholds próprios
  de webhook/outbox, e relatório de cobertura em CI;
- testes diretos de webhook e outbox para lease exclusivo, replay, corrida de
  upsert, checkpoints, backoff e redaction, com thresholds próprios no CI;
- testes de lockout adaptativo para retry-after, isolamento criptográfico por
  tenant, minimização de PII, métrica operacional e limpeza após sucesso;
- consumo concorrente de OTP, reset e impersonação testado; reset de senha
  corrigido de leitura/escrita separadas para compare-and-swap atômico;
- logs de reset deixaram de registrar email e passaram a usar evento, tenant e
  identificador interno;
- suíte E2E C0 migrada de Mongo standalone para replica set descartável, com
  asserção explícita de suporte transacional e helper reutilizável;
- factories compartilhadas e determinísticas para tenant, admin, produto,
  lote, pedido, pagamento e webhook, com seed, clock e overrides testados;
- matriz negativa ampliada para configuração/referência de pagamento ausente,
  status não terminal, erro de persistência, pedido ausente, evento fiscal,
  snapshot inválido, pending token e purpose inválidos e tenant ausente;
- login direto/2FA, reset sem enumeração, criação auditada de impersonação e
  pipeline `order.created` cobertos, incluindo HMAC, ledger e email;
- máquina de estados de pedidos coberta diretamente para CAS, idempotência,
  monotonicidade, auditoria, estoque, reembolso, outbox, fiscal e reconciliação;
- checkout coberto diretamente para precificação server-side, variações,
  fulfillment, cupom, estoque, idempotência, transação e compensação;
- estoque coberto diretamente para entrada/custo, ajustes, perdas, FEFO,
  ledger de venda, source keys, estorno transacional e consultas;
- inicialização de pagamento coberta diretamente para lease concorrente,
  idempotência no gateway, persistência, retry/backoff, recuperação e
  contingência Pix explícita, incluindo redaction de credenciais;
- exportação e exclusão LGPD cobertas diretamente para vínculo exato do
  titular, campos permitidos, senha, pedidos abertos, anonimização e auditoria;
  anonimização, inscrições e conta agora são alteradas na mesma transação;
- saga de reembolso integral coberta diretamente para lease, concorrência,
  idempotência, confirmação ambígua, persistência, backoff e redaction;
- venda PDV coberta diretamente para preço e variação server-side, pagamento,
  caixa, corrida de estoque, rollback/compensação, ledger, recebível e fiscal;
- sessões de caixa cobertas diretamente para abertura única, movimentos,
  vendas em dinheiro, conferência, fechamento, auditoria e paginação;
- reembolsos parciais e substituições cobertos diretamente para reserva
  concorrente, limites, itens, gateway, reposição best-effort e auditoria;
- boundary transacional coberto para replica set/sharded, cache, fallback de
  desenvolvimento, fail-closed em produção, commit, erro e encerramento;
- plugin multi-tenant validado contra Mongo real para queries, aggregates,
  save e insertMany; escritas agora exigem contexto e ignoram tenant do payload;
- contrato Mercado Pago coberto para Pix, Checkout Pro, consulta, conversão de
  centavos, idempotência e reembolsos integrais/parciais;
- webhook ampliado para workers de replay, reconciliação e recuperação,
  reentrância, estados terminais, backoff máximo e falhas entre tenants;
- lockout adaptativo ampliado para corrida do índice único, retry-after mínimo,
  buckets expirados, falha de persistência e ausência de lock prematuro;
- Pix offline validado para valor positivo, chave e recebedor, limites EMV,
  normalização de txid/nome/cidade e CRC16 do BR Code;
- resolução HTTP do tenant coberta para health, host BFF/Host, ausência de
  loja, propagação/limpeza do contexto e plano de controle de loja suspensa;
- health/readiness coberto para processo vivo, Mongo indisponível, ping com
  timeout, alias legado, SHA imutável e resposta 503 consumida pelo rollback;
- contexto HTTP coberto para propagação segura de `requestId`, correlação de
  logs e métricas RED, rotas normalizadas sem query/PII, abortos 499 e
  deduplicação dos eventos `finish`/`close`;
- autorização central coberta para rota pública/protegida, autenticação
  opcional, identidade ausente, papel incompatível, superadmin e feature não
  incluída no plano, com fail-closed para plano desconhecido;
- contrato HTTP coberto para versionamento atual/legado, headers de migração,
  códigos de erro estáveis, correlação, envelope nulo e downloads; respostas
  autenticadas, de auth e de pedido individual recebem política `no-store`;
- filtro global de exceções coberto para validação v1/legada, correlação,
  lockout com `Retry-After`, redaction de falhas internas e contexto Sentry
  controlado por tenant/rota sem inventar identidade em erros de plataforma;
- rate limiting Mongo coberto para incremento atômico distribuído, janela e
  bloqueio, corrida de upsert por índice único, TTL de limpeza, erro do driver
  sem retry indevido e ausência de bucket com comportamento fail-closed;
- lock distribuído de crons coberto para lease por owner, exclusão entre
  réplicas, ordem adquirir/executar/liberar, liberação após falha da task e
  expiração segura quando o Mongo impede a liberação imediata;
- envelope criptográfico de configurações coberto para AES-GCM com AAD por
  tenant/campo, rotação de keyring, plaintext legado, adulteração, contexto
  trocado, envelopes/chaves inválidos e boot de produção sem chave dedicada;
- invalidação de cache entre réplicas coberta para canais isolados, descarte
  do próprio eco, handler idempotente, falhas opacas de pub/sub, fallback por
  TTL, ausência de Redis e shutdown parcial sem interromper a aplicação;
- recuperação de pedido pendente coberta para lock entre réplicas, cutoff,
  contexto por tenant, domínio próprio/plataforma, falha de e-mail sem marcação
  falsa e isolamento de falha entre lojas; o log agora conta só envios reais;
- alertas de lotes próximos do vencimento cobertos para lock, horizonte de três
  dias, contexto por tenant, destinatários ausentes/múltiplos, payload mínimo
  sem custo interno, falha de provedor e continuidade entre lojas;
- régua de cobrança coberta para lock, marcos de inadimplência 0/3/6, graça de
  sete dias, downgrade/reconciliação/evento em ordem, trial 3/1, onboarding,
  somente admins master, domínio próprio/plataforma e falhas isoladas por loja;
- relatórios de cobertura da API e web retidos como artefatos por 14 dias;
- lint local e CI da API alinhados em `--max-warnings=0`;
- matriz C0–C3 e ledger das invariantes em
  [`ENGINEERING_RISK_MATRIX.md`](./ENGINEERING_RISK_MATRIX.md);
- ADRs de testes orientados a risco e boundaries arquiteturais;
- checklist de PR para contrato, tenant, autorização, transação,
  observabilidade, acessibilidade, performance e rollback.
- gate arquitetural local/CI para 607 arquivos e 1.625 imports internos,
  bloqueando ciclos, acoplamento frontend/API, `lib` dependente de UI,
  DTO/schema dependente de casos de uso e controller importado fora de módulo;
- baseline de complexidade por tamanho, decisões, imports, churn e arquivos
  client-side, com oito hotspots e ordem de extração registrados em
  [`ENGINEERING_COMPLEXITY_BASELINE.md`](./ENGINEERING_COMPLEXITY_BASELINE.md);
- endpoints de domínio próprio extraídos do controller monolítico de tenants,
  preservando rotas e operationIds; controller principal caiu de 565 para 446
  linhas e o novo boundary possui gate próprio de 100%;
- teste E2E do arranjo do dia corrigido para respeitar a virada UTC/fuso da
  loja sem retry cego; regra ganhou suíte determinística para seleção, estoque,
  atividade, cutoff padrão, instante absoluto e fechamento após 23h;
- endpoints de go-live extraídos do controller de tenants com checklist,
  publicação/despublicação idempotentes e auditoria protegidos; controller
  principal caiu novamente, de 446 para 372 linhas, sem mudança semântica no OpenAPI;
- plano de controle de tenants extraído para boundary exclusivo de superadmin:
  paginação/contagens, plano e domínio assistido, purge, listagem de admins e
  reset de senha ganharam 11 testes e gate próprio de 100%;
- cadastro público de tenant extraído com 4 cenários de compensação e ciclo de
  vida: criação do master no contexto correto, limpeza do tenant órfão, trial,
  boas-vindas, domínio padrão e preset de personalidade; o controller principal
  terminou o lote com 171 linhas, contra as 565 da baseline;
- consultas agregadas da plataforma extraídas de `TenantsService`: paginação,
  referrals, lojas publicadas, consumo mensal, contagens por tenant e MRR agora
  vivem em um boundary de leitura com 11 testes e cobertura integral;
- resolução de host retirada do serviço de lifecycle para um caminho quente
  dedicado, com cache positivo/negativo, TTL, limite de cardinalidade e
  invalidação entre réplicas cobertos por 10 testes e gate de 100%; o serviço
  central caiu de 524 para 306 linhas;
- `orders.repository.ts` começou a ser fatiado por responsabilidade mantendo a
  fachada existente: leituras/listagens/exportação e a saga de inicialização e
  reconciliação de pagamentos ganharam repositories próprios, 22 testes e
  gates integrais; o arquivo central caiu de 632 para 408 linhas;
- fatiamento do repository de pedidos concluído com boundaries adicionais de
  reembolso/resolução e escritas/transições CAS; a fachada central terminou com
  254 linhas e zero decisões, enquanto leases, compensações, histórico
  append-only e compatibilidade de pagamentos legados ganharam 16 testes;
- `checkout-form.tsx` concluiu decomposição vertical: política de envio/retry e
  idempotência saiu para hook próprio, cutoff de entrega virou função pura e
  dados do cliente, entrega/endereço, cupom, cartão, retirada e CTAs viraram
  componentes diretamente testáveis; o container caiu de 578 para 163 linhas
  e ganhou 21 testes neste lote;
- `onboarding-wizard.tsx` foi dividido em container, modelo puro, workflow de
  persistência/IA e apresentação por etapa; o container caiu de 624 para 113
  linhas, as falhas parciais entre aparência e conclusão ficaram testáveis e
  os novos boundaries ganharam 14 testes;
- `layout-pickers.tsx`, maior arquivo visual da baseline, foi dividido entre
  pickers estruturais, pickers de conteúdo e primitivas acessíveis comuns; o
  arquivo principal caiu de 861 para 390 linhas e os três boundaries ficaram
  com cobertura integral em 6 testes de interação;
- `campaigns-manager.tsx` foi separado em container/listagem, editor,
  controles, modelo puro e workflow assíncrono; o manager caiu de 656 para 126
  linhas, o total distribuído caiu para 592 linhas e 15 testes cobrem datas,
  payload, templates, IA, create/update, retry, produtos e exclusão confirmada;
- `finance.service.ts`, hotspot com 54 decisões, foi dividido em boundary de
  consulta/configuração e boundary de compras/recebimento, mantendo a fachada
  usada pelos demais módulos; o serviço central caiu de 354 para 201 linhas e
  os novos serviços ganharam 12 testes e gates próprios;
- `platform-manager.tsx` foi dividido em container paginado, linha expansível,
  usuários, confirmação destrutiva e fetcher; o arquivo principal caiu de 553
  para 215 linhas, o total distribuído caiu para 392 e 19 testes protegem
  paginação, plano, suspensão, impersonação, senha e purge/storage parcial;
- a segunda rodada de `appearance-manager.tsx` extraiu identidade/layout e
  conteúdo/home para boundaries próprios; após o crescimento funcional desde
  a primeira extração, o container caiu de 548 para 199 linhas e o conjunto
  distribuído para 365, com 6 testes novos e 98,82% de branches;
- `settings-manager.tsx` foi separado em modelo puro de payload, workflow de
  persistência e boundaries de operações e pagamentos; o manager caiu de 441
  para 53 linhas, o conjunto distribuído caiu para 323 e 19 testes protegem
  validação, revalidação, credenciais, Pix, catálogo e interações do formulário;
- o lote de catálogo e estoque separou busca/paginação, mutações, métricas de
  margem, alertas, tabela, formulário de movimentação e ledger: os containers
  `products-manager.tsx` e `stock-manager.tsx` caíram de 382/295 para 46/19
  linhas, respectivamente, e o total combinado caiu de 677 para 414 linhas;
  43 testes protegem debounce, create/update/delete, margem, estoque baixo,
  validade FEFO, payloads de entrada/ajuste/perda, falhas e revalidação;
- `mail.service.ts` teve composição de cobrança, onboarding, recuperação,
  OTP, reset, pedido/status e estoque extraída para templates puros; o serviço
  caiu de 435 para 135 linhas após transporte SMTP/fila também virar adapter;
  os três boundaries de template têm gates de 100% e o transporte tem 97,87%
  de statements, 80% de branches e 100% de functions/lines;
- o núcleo de derivação de `metrics.service.ts` foi isolado em modelo puro:
  lucro, margem, ticket, itens/pedido, comparação de períodos, prova social e
  série diária contínua saíram das pipelines; em seguida, vendas, refunds,
  origem, pagamento, ranking e receita diária foram para query service próprio;
  movimentos, valuation, baixo/esgotado e validade foram para outro query
  service; a fachada caiu de 354 para 59 linhas, o total para 260 e os três
  novos boundaries têm cobertura integral e gates próprios;
- o primeiro boundary C0 de `auth.service.ts` centralizou geração e hash de
  tokens opacos, HMAC de OTP e URL de reset; o link agora normaliza path/query,
  codifica o token e rejeita protocolos fora de HTTP(S), com gate integral;
- `auth.service.ts` fechou a lacuna de branches deixada pela extração acima
  (66,03%, abaixo da própria trava de functions do arquivo, que estava
  vermelha em 75% contra o mínimo de 76%): oito cenários novos cobrem a
  recusa de boot em produção sem SMTP com 2FA exigido, o fallback que desliga
  o 2FA fora de produção sem SMTP, cadastro e login de cliente (sucesso e
  senha incorreta), revogação de sessão de admin inexistente e impersonação
  sem administrador master na loja; o arquivo foi para 99,23% statements,
  84,9% branches, 100% functions/lines e o gate próprio subiu de 86/66/76/86
  para 99/84/100/100;

## Baseline comprovada localmente

| Controle | Resultado |
| --- | --- |
| Frontend unitário | 30 suítes, 154 testes, todos verdes |
| Frontend crítico | 90,82% statements; 87,91% branches; 80,12% functions; 91,98% lines |
| Onboarding | 86,95% statements; 75,51% branches; 75,55% functions; 89,10% lines |
| Pickers de layout | 100% em statements, branches, functions e lines |
| Campanhas | 98,13% statements; 86,36% branches; 95,56% functions; 100% lines |
| Plataforma web | 96% statements; 91,52% branches; 90% functions; 100% lines nos componentes extraídos |
| Seções de aparência | 74,33% statements; 98,82% branches; 67,77% functions; 74,10% lines |
| Configurações web | 92,59% statements; 91,66% branches; 84% functions; 91,66% lines |
| Catálogo e estoque web | 95,51% statements; 92,85% branches; 86% functions; 98,29% lines |
| Templates de e-mail | 100% em statements, branches, functions e lines |
| Transporte de e-mail | 97,87% statements; 80% branches; 100% functions e lines |
| Modelo de métricas financeiras | 100% em statements, branches, functions e lines |
| Queries de vendas e métricas | 100% em statements, branches, functions e lines |
| Queries de estoque e métricas | 100% em statements, branches, functions e lines |
| Tokens de credenciais de autenticação | 100% em statements, branches, functions e lines |
| API unitária | 58 suítes, 574 testes, todos verdes |
| API E2E transacional | 5 suítes, 128 testes sobre replica set, todos verdes |
| Factories C0 | 7 agregados; reprodução por seed/clock verificada em 2 testes |
| API global | 48,05% statements; 40,06% branches; 38,61% functions; 47,94% lines |
| AuthService | 99,23% statements; 84,9% branches; 100% functions; 100% lines |
| Webhook de pagamento | 95,86% statements; 100% branches/functions; 95,49% lines |
| Worker de outbox | 84,29% statements; 78,94% branches; 78,57% functions; 85,08% lines |
| Máquina de estados | 98,01% statements; 81,63% branches; 100% functions/lines |
| Política de transições | 100% em statements, branches, functions e lines |
| CheckoutService | 100% statements/functions/lines; 80% branches |
| StockService | 100% statements/functions/lines; 87,50% branches |
| PaymentInitializationService | 98,78% statements; 79,54% branches; 100% functions/lines |
| PrivacyService | 97,93% statements; 77,08% branches; 100% functions/lines |
| OrderRefundService | 100% em statements, branches, functions e lines |
| PosSaleService | 100% statements/functions/lines; 89,47% branches |
| CashSessionsService | 100% statements/functions/lines; 86,66% branches |
| OrderResolutionService | 100% statements/functions/lines; 95% branches |
| Tenant scope plugin | 97,14% statements; 75% branches; 100% functions/lines |
| TransactionRunner | 100% em statements, branches, functions e lines |
| MercadoPagoService | 98,48% statements; 77,94% branches; 100% functions; 98,38% lines |
| AuthAttemptService | 100% statements/functions/lines; 93,75% branches |
| PixService | 100% em statements, branches, functions e lines |
| TenantResolverMiddleware | 100% statements/functions/lines; 84,61% branches |
| HealthController | 100% em statements, branches, functions e lines |
| RequestContextMiddleware | 100% statements/functions/lines; 81,81% branches |
| Guards de autenticação, papel e plano | 100% em statements, branches, functions e lines |
| Contrato e envelope HTTP | 100% em statements, branches, functions e lines |
| Filtro global de exceções | 100% em statements, branches, functions e lines |
| MongoThrottlerStorage | 100% em statements, branches, functions e lines |
| CronLockService | 100% em statements, branches, functions e lines |
| SecretEncryptionService | 98,33% statements; 96% branches; 100% functions; 98,18% lines |
| CacheInvalidationBus | 100% em statements, branches, functions e lines |
| AbandonedOrderService | 100% em statements, branches, functions e lines |
| StockAlertsService | 100% em statements, branches, functions e lines |
| BillingDunningService | 100% em statements, branches, functions e lines |
| TenantDomainsController | 100% em statements, branches, functions e lines |
| DailyPickService | 100% statements/functions/lines; 83,33% branches |
| TenantGoLiveController | 100% em statements, branches, functions e lines |
| TenantPlatformQueryService | 100% em statements, branches, functions e lines |
| TenantHostResolverService | 100% em statements, branches, functions e lines |
| OrderReadRepository | 100% em statements, branches, functions e lines |
| OrderPaymentInitializationRepository | 100% em statements, branches, functions e lines |
| OrderRefundRepository | 100% em statements, branches, functions e lines |
| OrderWriteRepository | 100% em statements, branches, functions e lines |
| FinanceQueryService | 100% statements/functions/lines; 80% branches |
| FinancePurchaseService | 100% statements/functions/lines; 79,41% branches |
| Grafo arquitetural | 656 arquivos; 1.760 dependências internas; zero ciclos |
| Bundle | vitrine 423,2/440 KB; painel exclusivo 542,9/545 KB; maior chunk 168,2/200 KB (gzip) |
| Qualidade estática | lint e type-check web; lint e build API verdes |

## Backlog local ordenado por risco

1. ~~Elevar branches C0 primeiro a 60% e depois a 75%~~ — todos os módulos C0
   com gate próprio listados na tabela acima estão em >= 75% de branches
   (`tenant-scope.plugin.ts` no limite, em exatos 75%); a baseline global de
   branches (40,06%) já passou da meta inicial de 35%. Elevar a baseline
   global além disso continua condicionado a testes de invariantes, não a
   cobertura por si.
2. ~~Separar os hotspots de tenants, pedidos e componentes listados no ADR
   0002~~ — os oito hotspots da baseline de complexidade foram extraídos (ver
   tabela de evolução em `ENGINEERING_COMPLEXITY_BASELINE.md`).
3. Próximo item de risco em aberto: `tenant-scope.plugin.ts` está exatamente
   no piso de 75% de branches (é o isolamento multi-tenant, C0 por definição)
   — vale reforçar antes que uma mudança futura o derrube abaixo do gate.
   Fora isso, os itens abertos do roadmap são os externos listados em
   "Aceite externo ainda aberto" (Core Web Vitals, carga/soak, CSP enforce,
   MFA forte, restore drill, dashboards).

## Aceite externo ainda aberto

- 28 dias de Core Web Vitals p75 e 30 dias de flaky rate;
- planos de query, carga, soak e capacidade em staging representativo;
- CSP enforce após análise do tráfego report-only;
- TOTP/WebAuthn obrigatório e step-up para usuários privilegiados;
- secrets gerenciados, rotação, PITR e restore drill com RPO/RTO;
- dashboards/alertas com owners, smoke pós-deploy e game days.

O deploy já executa smoke interno de readiness da API e versão da API/web com
rollback automático. O item acima permanece aberto para o smoke autenticado,
que exige uma identidade operacional dedicada e rotação fora do repositório.

Nenhum desses itens deve ser marcado concluído apenas por existir um script ou
documento. A evidência exigida está definida na matriz de risco.
