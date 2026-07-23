# P1 — progresso de implementação

Atualizado em 2026-07-23.

## Concluído

### Outbox transacional

- Checkout e mudanças de status persistem o evento na mesma transação do
  pedido.
- Ledger/FEFO, notificações e e-mail são etapas retomáveis, com lease e backoff.
- O ledger possui chave de origem única e não é repetido depois de uma falha de
  SMTP.
- O payload da outbox não duplica PII e eventos processados expiram em 30 dias.

### Coleções de maior volume

- O contrato comum de paginação aplica página 1, 20 itens por padrão e rejeita
  `limit > 100`.
- Pedidos administrativos e do cliente, produtos públicos/administrativos,
  cupons, eventos, inscrições e avaliações usam paginação limitada.
- Respostas trazem `total`, `page`, `limit` e `pages` sem remover as coleções
  que os consumidores atuais já utilizam.
- A exportação de pedidos usa cursor do MongoDB e streaming HTTP; o processo não
  monta o histórico inteiro no heap.
- O CSV usa projeção mínima, BOM UTF-8, escaping de aspas e neutralização de
  células que poderiam ser interpretadas como fórmulas.
- A visão de plataforma pagina lojas de 20 em 20, preserva os cards globais por
  contagens no banco e agrega produtos/pedidos/admins somente dos tenants da
  página atual.
- A projeção da plataforma exclui tokens de domínio e identificadores internos
  de billing; o painel e o BFF navegam pelas páginas sem carregar todas as
  lojas.
- A rota operacional de domínios também é paginada e o sincronizador TLS
  percorre todas as páginas antes de emitir ou remover configurações.
- Listas legadas pequenas de equipe, entrega, retirada, lotes e alertas de
  estoque receberam tetos defensivos de 100 ou 200 itens.

### Observabilidade e confiabilidade do deploy

- A API gera ou valida `X-Request-ID`, propaga o ID por contexto assíncrono e o
  devolve tanto no header quanto no corpo padronizado dos erros.
- Erros enviados ao Sentry carregam `request_id`, rota e tenant; logs HTTP não
  incluem body, query, IP, telefone, endereço ou dados do cliente.
- Em produção, o logger do Nest emite JSON de uma linha; cada request registra
  método, rota normalizada, status, duração, tenant, plano e aborto.
- Métricas RED do processo ficam em `/api/operations/metrics`, restritas a
  superadmin, com cardinalidade máxima de 200 rotas e destaques para checkout e
  webhook de pagamento.
- `/api/health/live` testa o processo; `/api/health/ready` faz ping no Mongo com
  timeout e responde 503 quando a API não deve receber tráfego.
- API e web possuem health checks independentes no Compose; a API de produção
  também passou a executar como usuário não-root.
- O deploy preserva `.image-tags.previous`, confirma readiness e o SHA de API e
  web e restaura automaticamente imagens e configuração nginx se o `up`, o
  `nginx -t` ou o smoke falharem.

### Credenciais de pagamento e sessões

- O token do Mercado Pago é armazenado em envelope AES-256-GCM versionado, com
  IV aleatório, tag de autenticação e AAD ligado ao tenant/campo.
- Produção falha no boot sem `SETTINGS_ENCRYPTION_KEY`; desenvolvimento e teste
  exercitam a mesma cifra com chave derivada, sem facilitar uma configuração
  insegura no ambiente real.
- Plaintext legado é recifrado com compare-and-swap na primeira leitura. O
  comando `secrets:rotate` percorre todas as lojas para concluir migrações e
  rotações sem depender de tráfego.
- A chave atual e chaves anteriores possuem identificadores; valores lidos por
  chave anterior são recifrados automaticamente pela atual.
- Nenhum GET administrativo devolve token ou ciphertext ao navegador. O painel
  recebe apenas `mercadoPagoAccessTokenConfigured` e exige ação explícita para
  substituir ou remover a credencial.
- JWTs administrativos carregam `sessionVersion`, validada no Mongo em toda
  request protegida. Troca/reset de senha, alteração de papel, remoção e logout
  invalidam tokens emitidos anteriormente.
- Existe revogação explícita em `POST /api/auth/admin/revoke-sessions`; o logout
  do painel a executa antes de apagar o cookie HTTP-only.

### Regressão de navegador e acessibilidade

- Playwright sobe API, seed, Next e um replica set MongoDB descartável em
  portas isoladas, sem reutilizar ou alterar o Compose de desenvolvimento.
- O fluxo crítico cobre catálogo, carrinho, fechamento por teclado, retirada,
  criação real do pedido/Pix e confirmação; autenticação protegida cobre
  redirecionamento, login e dashboard administrativo.
- axe-core valida WCAG A/AA na home com consentimento, catálogo, login,
  dashboard e checkout em viewport móvel.
- O carrinho possui foco inicial, trap de Tab, Escape, restauração de foco,
  `inert` e ocultação semântica quando fechado.
- Contraste de textos secundários, semântica da avaliação, carrossel rolável,
  paginação e alvos de toque foram corrigidos a partir dos resultados do axe.
- O CI instala Chromium, executa os quatro cenários e publica relatório,
  screenshots, vídeos e traces quando houver falha; imagens e deploy dependem
  desse gate.

### Leituras Mongoose sem hidratação

- Listagens paginadas de produtos, pedidos, pedidos do cliente, eventos,
  inscrições, avaliações, cupons, auditoria, tenants e domínios verificados
  usam `.lean()`; writes, transações e operações que dependem de métodos do
  documento continuam hidratadas.
- Um normalizador tipado e não mutável preserva o contrato público `id`, datas
  e campos de negócio enquanto remove `_id`, `__v`, `tenantId`,
  `passwordHash` e `sessionVersion`.
- O controller de plataforma não chama mais `toJSON()` em resultados de
  leitura e continua agregando estatísticas apenas dos tenants da página.
- Há teste unitário explícito do normalizador e a suíte e2e confirma os
  contratos paginados após a troca.

## Evidência automatizada

- API unit: 20 testes passando.
- API e2e: 82 testes passando.
- Browser E2E/a11y: 4 cenários passando.
- Os testes cobrem rejeição acima do teto, paginação padrão, o contrato da
  exportação CSV por streaming, neutralização de fórmulas, autorização da
  plataforma, resumo global, navegação entre páginas, IDs de correlação,
  liveness/readiness, autorização das métricas, cifra/rotação de credenciais,
  migração de plaintext e revogação imediata de JWT.

## Ainda pendente no P1

- Medir os índices com `explain()` em staging e registrar planos/latências
  representativos antes e depois.
- Conectar os contadores a armazenamento temporal externo, dashboards e
  alertas; as métricas atuais são deliberadamente locais ao processo.
- Medir e aprovar os SLOs propostos no runbook com tráfego real.
