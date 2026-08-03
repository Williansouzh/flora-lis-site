# P2 — progresso de implementação

Atualizado em 2026-07-24.

## Concluído

### Migrations versionadas de schema

- Runner com histórico em `schema_migrations`, lock global com takeover de
  lock abandonado (1h) e validação do registry (ids únicos, ordem imutável).
- `pnpm migrate` aplica pendentes; `pnpm migrate:status` só lista. Sem `down`:
  reverter é backup + migração corretiva nova.
- O deploy executa `node dist/database/migrate.js` com a imagem nova ANTES de
  trocar os containers; falha aborta o deploy com a versão anterior no ar.
- Migração `0001` materializa os índices críticos do P0 (idempotência de
  checkout, inbox de webhook, outbox, ledger e recuperação de
  pagamento/reembolso) como etapa explícita de deploy, em vez de efeito
  colateral do autoIndex.
- Procedimento operacional documentado no runbook (seção 21).

### Jobs LGPD

- `GET /privacy/me/export` e `POST /privacy/me/erase` (cliente autenticado,
  exclusão confirma a senha): exporta/anonimiza conta, pedidos — inclusive os
  de convidado com o mesmo e-mail — e inscrições em eventos.
- `POST /privacy/subjects/export` e `POST /privacy/subjects/erase` (papel
  master): atendem titulares sem conta, identificados por e-mail e/ou
  telefone exatos.
- A exclusão anonimiza pedidos preservando o registro financeiro
  (`privacyErasedAt`); pedidos com fulfillment em aberto bloqueiam com 409.
- Avaliações não guardam contato do titular e ficam para moderação manual
  (associação por nome seria insegura).
- Toda operação entra na auditoria (`lgpd.export`, `lgpd.erase`) sem duplicar
  PII, e as rotas têm throttle próprio.
- **UI (2026-07-24):** o cliente logado tem "Privacidade e dados" em `/conta`
  (exportar baixa um JSON; excluir confirma a senha num modal e encerra a
  sessão). O lojista master tem a página `/admin/privacidade` para titulares
  sem conta (exportar/excluir por e-mail/telefone, com modal de confirmação).
  Tudo via Server Actions chamando a API com o Bearer da sessão (mesmo padrão
  do login/logout); o link do painel aparece só para master/superadmin.

### Cascata de exclusão de tenant

- `DELETE /tenants/:id?confirm=<slug>` (superadmin) exige loja SUSPENSA e o
  slug exato — exclusão definitiva nunca a um clique.
- A cascata percorre todos os models com `tenantId` (schemas novos com
  `tenantScoped()` entram automaticamente), remove resets/OTPs dos admins e
  apaga o tenant por último; falha no meio deixa a operação repetível.
- A resposta lista contagens por coleção e o resultado sai no log estruturado
  da plataforma.
- **UI + limpeza de storage (2026-07-24):** em `/admin/plataforma`, loja
  suspensa ganha "Excluir definitivamente" com modal que exige digitar o slug.
  A rota BFF orquestra a cascata no banco e, em seguida, `deleteTenantUploads`
  (remove o prefixo `uploads/<id>/` no S3 em lotes, ou o diretório no volume).
  Se a limpeza do storage falhar após o banco já ter sido apagado, a operação
  não é revertida: a resposta traz `uploadsDeleted: false` e a UI orienta a
  limpeza manual.

### Refatoração do OrdersService

- O god service de 1.140 linhas foi particionado por fronteira de workflow,
  como recomendado na auditoria: `CheckoutService` (precificação server-side e
  núcleo transacional), `PaymentInitializationService` (saga da cobrança e
  contingência), `OrderRefundService` (saga de reembolso),
  `OrderStatusService` (máquina de estados, webhook → estado financeiro e
  recuperação de cancelamentos) e `OrderQueryService` (leituras e CSV
  streaming), além de `order-status.constants.ts` compartilhado.
- Controller e webhook de pagamento passaram a injetar o serviço específico;
  o comportamento foi preservado (mesmo contrato OpenAPI, byte a byte) e a
  suíte e2e completa continuou verde sem alterações de asserção.
- Nenhum serviço novo passa de ~340 linhas e as dependências são acíclicas:
  checkout → inicialização de pagamento; status → reembolso.

### Refatoração dos componentes administrativos grandes

- `orders-manager.tsx` (800 linhas) foi particionado em `components/admin/orders/`:
  `use-orders-list` (filtros com debounce, chave do SWR, mutação de status),
  `view-mode` (external store da preferência card/lista), `order-filters`,
  `order-item`, `order-details` e `payment-reconciliation-alert`. O container
  ficou com 108 linhas e o detalhe expandido — antes ~90 linhas duplicadas
  entre os modos card e lista — passou a existir uma vez só.
- `appearance-manager.tsx` foi dividido em `components/admin/appearance/`:
  `use-appearance` (tema, seções e salvamento), campos/pickers, identidade e
  layout, conteúdo e home. Após novas funcionalidades elevarem o arquivo a 548
  linhas, a segunda rodada deixou o container com 199 e o conjunto distribuído
  com 365 linhas.
- `team-manager.tsx` (430 linhas) teve seus subcomponentes internos movidos
  para `components/admin/team/` (`team-row`, `add-user-section`,
  `my-password-section`); o container ficou com 116 linhas.
- `checkout-form.tsx` teve a lógica de negócio extraída para
  `components/checkout/hooks/` (`use-cep-lookup` com auto-fill + cotação de
  frete, `use-coupon` com validação e publicação no store da UI e
  `use-checkout-submission` com idempotência/retry). Dados do cliente,
  fulfillment/endereço, cupom, cartão, retirada e ações também foram separados
  em componentes testáveis; o arquivo principal agora é um container de 163
  linhas dedicado a stores, hooks e composição.
- `onboarding-wizard.tsx` passou de 624 para 113 linhas: derivação de preset e
  payload ficou em modelo puro, chamadas sequenciais de aparência/tenant e IA
  ficaram em hook próprio, e as seis etapas foram isoladas da orquestração. Os
  14 testes cobrem seleção, normalização, geração de copy, persistência parcial,
  retry, skip, acessibilidade dos cards e prévia do tema.
- `layout-pickers.tsx` passou de 861 para 390 linhas, mantendo a fachada de
  imports existente. Wireframes de conteúdo foram agrupados separadamente e
  `PickerGroup`, `PickerOption`, paleta e barras passaram a ser primitivas
  compartilhadas; todas as variantes e callbacks têm cobertura integral.
- `campaigns-manager.tsx` passou de 656 para 126 linhas. Modelo de datas,
  templates, validação e payload, hook de IA/persistência, editor e controles
  de produtos/publicação foram isolados; criação, PUT de edição, erros
  retryable, confirmação de exclusão e upsert da listagem ficaram testados.
- `finance.service.ts` passou de 354 para 201 linhas sem alterar o controller:
  bootstrap, configuração, dashboard, fluxo de caixa e listagens foram para
  `FinanceQueryService`; criação, pedido e recebimento de compras foram para
  `FinancePurchaseService`. Os 12 testes protegem parcelas, catálogo, custo de
  estoque, recebimento parcial, contas a pagar idempotentes e filtros.
- `platform-manager.tsx` passou de 553 para 215 linhas. Linha da loja, usuários,
  reset privilegiado de senha, modal de purge e fetcher foram isolados; 19
  testes cobrem paginação, revalidação SWR, plano, suspensão, impersonação por
  fragment, confirmação por slug e aviso de storage órfão.
- `settings-manager.tsx` passou de 441 para 53 linhas. Modelo de formulário e
  payload, persistência/revalidação, operações da loja e pagamentos foram
  isolados; 19 testes cobrem valores e cutoff inválidos, erros e retry da API,
  segredo do Mercado Pago, contingência Pix, catálogo e sanitização do WhatsApp.
- `products-manager.tsx` e `stock-manager.tsx` passaram de 382/295 para 46/19
  linhas. Busca paginada, mutações, margem, alertas, tabela, operação de estoque
  e histórico FEFO foram isolados; 43 testes cobrem debounce, CRUD, falhas,
  revalidação, custo, validade, estoque baixo e movimentos assinados do ledger.
- `mail.service.ts` passou de 435 para 135 linhas: templates de lifecycle e
  transacionais, escaping, moeda, URLs e transporte SMTP/fila foram isolados.
  Os templates têm cobertura integral; o adapter cobre fallback Redis, retry
  estrito, best-effort, worker e remetente tenant-aware.
- `metrics.service.ts` passou de 354 para 59 linhas; derivações financeiras e
  séries ficaram em modelo puro, enquanto pipelines de vendas, refunds, origem,
  pagamento, ranking e receita diária ficaram em query service; movimentos,
  valuation e validade ficaram em boundary de estoque. Os três têm cobertura
  integral e contratos públicos preservados.
- `auth.service.ts` iniciou decomposição C0 com boundary criptográfico para
  tokens opacos, hashes SHA-256/HMAC e links de reset HTTP(S); o boundary tem
  cobertura integral e preserva os testes concorrentes de uso único.
- Todas as refatorações são de comportamento preservado: mesma marcação, mesmas
  chamadas de API e nenhuma mudança de contrato.

### Lint zerado e política `--max-warnings=0`

- As sete advertências do web foram eliminadas: `setState` síncrono em efeito
  substituído por estado derivado no render (`admin-shell`, `site-header`) e
  por `useSyncExternalStore` (hidratação no header, preferência card/lista em
  `orders-manager`, motion reduzido em `scroll-reveal`).
- Os três formulários trocaram `watch()` por `useWatch` — o React Compiler
  volta a compilar `checkout-form`, `product-form` e `event-form`; os novos
  apontamentos de refs no checkout foram resolvidos movendo `handleSubmit` e o
  lookup de CEP para handlers de evento.
- `--max-warnings=0` agora faz parte do script `lint` do web e da API, então o
  gate existente do CI passa a falhar em qualquer advertência nova.

### Budgets de bundle e Core Web Vitals

- Gate de bundle: `scripts/check-bundle-budget.mjs` soma o JS cliente gzipado
  de `.next/static/chunks` e falha se ultrapassar `bundle-budget.json` (total
  850 KB, maior chunk 200 KB; atual ~740/168 KB). Roda como passo do CI após o
  build (`pnpm budget:check`); subir o teto é uma mudança deliberada e
  revisável.
- Core Web Vitals: como o deploy é self-hosted (não Vercel), foi adicionado um
  RUM próprio — `WebVitalsReporter` (client, `useReportWebVitals` + `sendBeacon`)
  envia LCP/INP/CLS/FCP/TTFB por rota ao sink `/api/vitals`, que registra um
  log estruturado tenant-tagueado, sem PII (rota normalizada, sem query/ids).
  Métricas de desempenho são anônimas, então não dependem do consentimento de
  analytics.

### Taxonomia de métricas de produto

- `docs/METRICS_TAXONOMY.md` define os eventos tenant-safe (aquisição,
  ativação, funil de checkout, retenção, receita) e as dimensões de medição de
  uso, mapeando quais sinais já existem no código (signup, onboarding,
  `order.created`/GMV, falha de checkout, dunning, quota de storage) e os três
  eventos client-side do funil que faltam. A pipeline/dashboard de analytics
  fica documentada como próximo passo, condicionada à escolha de coletor — não
  construída especulativamente, como a própria auditoria recomenda.

## Evidência automatizada

- API unit: 35 testes passando (runner de migrations: aplicação em ordem,
  idempotência, lock, takeover de lock abandonado, registry inconsistente).
- API e2e: 97 testes passando, incluindo a suíte LGPD (exportação, bloqueio
  por pedido aberto, senha incorreta, anonimização com preservação financeira,
  fluxo de convidado, autorização por papel e cascata de tenant com
  verificação de coleções zeradas).
- OpenAPI v1 e tipos do consumidor regenerados; lint (0 advertências nos dois
  pacotes), type-check, builds web/API e validadores de
  workflow/actions/compose passando.
- Gate de bundle verde (~740/168 KB dentro de 850/200 KB).
- Playwright não foi reexecutado localmente neste lote; o gate do CI cobre o
  checkout alterado (fluxo real de pedido/Pix).

## Pendente no P2

Todos os itens técnicos locais do P2 foram concluídos. Restam frentes de
infraestrutura e de produto/negócio, fora do escopo de código local:

- Instrumentar os 3 eventos client-side do funil e conectar a telemetria
  (Web Vitals + contadores RED + funil) a armazenamento temporal e dashboard —
  depende da escolha de coletor (ver `METRICS_TAXONOMY.md`).
- Mongo HA/PITR e compute horizontalmente escalável (infraestrutura).
