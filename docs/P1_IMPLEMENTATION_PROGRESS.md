# P1 — progresso de implementação

Atualizado em 2026-07-24.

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
- Métricas RED do processo ficam em `/api/v1/operations/metrics`, restritas a
  superadmin, com cardinalidade máxima de 200 rotas e destaques para checkout e
  webhook de pagamento.
- `/api/v1/health/live` testa o processo; `/api/v1/health/ready` faz ping no Mongo com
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

### Inicialização e contingência de pagamento

- A etapa entre persistir o pedido e disponibilizar a instrução Pix é uma saga
  com estado, tentativas, lease distribuído e backoff exponencial de 30 segundos
  a uma hora.
- Retry com a mesma chave idempotente e o worker por tenant retomam a operação
  sem criar outro pedido, debitar estoque novamente ou duplicar a cobrança.
- Quando Mercado Pago está configurado, erro do gateway falha fechado. A troca
  para Pix direto depende de uma política explícita, desabilitada por padrão e
  condicionada a uma chave Pix válida.
- Pedido, confirmação e painel mostram o trilho efetivo e a contingência. Falha,
  recuperação e fallback geram auditoria, logs e contadores operacionais.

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

### Hardening complementar

- O checkout consulta CEP por um proxy server-side validado, com timeout e
  cache; IP e referrer do comprador não são mais enviados diretamente ao
  ViaCEP.
- Mutações administrativas usam token CSRF double-submit além da verificação
  de `Origin`; o token é criado no login, renovado para sessões legadas e
  removido no logout.
- O seed destrutivo falha antes de conectar ao Mongo em produção sem
  `ALLOW_PRODUCTION_SEED=true`, credencial não-demo e senha de ao menos 16
  caracteres.
- Uploads não confiam mais em extensão ou MIME declarado: Sharp valida o
  formato real, decodifica e reencoda em WebP, aplicando autorrotação e
  removendo EXIF/XMP/ICC e bytes anexados.
- A ingestão limita 5 MB, 8.000 pixels por eixo, 40 milhões de pixels
  decodificados e 60 frames; a saída é reduzida para até 2.560 pixels e servida
  com `nosniff`.
- Objetos usam prefixo isolado por tenant e quota configurável de 250 MB. Em
  produção, o Next falha no boot sem bucket S3 e URL HTTPS do CDN; o volume
  legado fica somente para leitura.
- CSP usa nonce criptográfico novo por request, `strict-dynamic`,
  `frame-ancestors 'none'`, coleta sanitizada e limitada de violações e rollout
  configurável entre `report-only` e `enforce`.
- Headers de referrer, MIME sniffing, framing, isolamento de origem e
  `Permissions-Policy` são aplicados pelo Next e normalizados no Nginx para o
  domínio principal e domínios próprios; HSTS agora também cobre estes últimos.
- O rate limit global deixou de ser um `Map` por processo: contadores, janela,
  bloqueio e expiração TTL vivem no Mongo com incremento atômico, compartilhado
  por todas as réplicas da API e sem persistir IP/rota/tenant em texto claro.
- O Express confia apenas na allowlist `TRUST_PROXY`; `true`, `all` e `*`
  falham no boot. O nginx de borda sobrescreve `X-Forwarded-For` e o BFF repassa
  a cadeia limpa, evitando que todos os visitantes sejam agrupados no IP do
  container web.
- Tentativas de senha usam HMAC de tenant+conta e tenant+conta+IP. Cinco falhas
  na mesma origem iniciam lockout progressivo de 1, 5, 15 e 60 minutos; ataques
  distribuídos também encontram um bucket global da conta.
- Conta inexistente percorre um hash bcrypt válido, recebe a mesma mensagem e
  entra nos mesmos buckets. Lockouts emitem log estruturado sem PII, métrica
  operacional e `Retry-After`; sucesso ou redefinição de senha limpam todos os
  buckets daquela conta.
- Health checks não dependem do backend de throttle; liveness também ignora a
  resolução de tenant para continuar útil durante indisponibilidade do Mongo.
- A instrumentação Sentry do web usa as convenções do Next 16:
  `instrumentation.ts`, `onRequestError`, `instrumentation-client.ts`,
  transições do App Router, configuração Node/Edge e `app/global-error.tsx`.
- Eventos removem query, fragmento, body, cookies e headers de autenticação,
  mantêm `sendDefaultPii=false` e mascaram texto/mídia no Session Replay.
- O DSN público é injetado no build da imagem, a release usa o SHA do commit e
  source maps só são publicados quando token, organização e projeto existem.
  O token entra por secret efêmero do BuildKit e não fica no container runtime.
- Todos os Actions remotos do CI estão fixados por commit SHA; um verificador
  local/CI rejeita referências móveis futuras.
- Trivy bloqueia achados HIGH/CRITICAL no filesystem, dependências, segredos,
  Docker/Compose e IaC, e repete a análise nas imagens API/web.
- A imagem imutável do SHA é publicada para análise, mas `latest` só é
  promovida depois do scan. BuildKit anexa SBOM e provenance `mode=max`; deploy
  continua consumindo exclusivamente a tag do commit aprovado.

### Contrato da API v1

- Os mesmos controllers atendem o contrato atual em `/api/v1/*`; `/api/*`
  permanece temporariamente disponível com `Deprecation`, `Sunset` em
  31/01/2027 e link para a rota sucessora.
- Sucessos JSON v1 usam `{ data, meta }`; erros usam `{ error, meta }`, com
  código estável, timestamp, versão e o request ID quando disponível.
- A exportação CSV permanece streaming e não recebe envelope JSON.
- `api/openapi/v1.json` é gerado a partir da aplicação real e publica apenas as
  rotas v1. Swagger usa o mesmo documento.
- `types/generated/api-v1.d.ts` é derivado do OpenAPI. O cliente server-side
  aceita apenas caminhos presentes nesse contrato, incluindo parâmetros e
  query string.
- CI falha quando o OpenAPI ou os tipos gerados não correspondem ao código.
  O BFF usa `/api/v1` por padrão; integrações legadas podem migrar durante a
  janela anunciada.

## Evidência automatizada

- API unit: 29 testes passando.
- API e2e: 86 testes passando, incluindo lockout adaptativo, compatibilidade
  legada, envelope v1 e código estável de erro.
- Browser E2E/a11y: 4 cenários passando.
- Os testes cobrem rejeição acima do teto, paginação padrão, o contrato da
  exportação CSV por streaming, neutralização de fórmulas, autorização da
  plataforma, resumo global, navegação entre páginas, IDs de correlação,
  liveness/readiness, autorização das métricas, cifra/rotação de credenciais,
  migração de plaintext, revogação imediata de JWT, falha fechada e recuperação
  idempotente da inicialização de pagamento e rejeição de bytes falsos no
  upload, presença da CSP report-only e bloqueio de capabilities do navegador.
  A unidade também cobre composição tenant+IP e recusa de trusted proxy
  irrestrito.

## Ainda pendente no P1

- Medir os índices com `explain()` em staging e registrar planos/latências
  representativos antes e depois.
- Conectar os contadores a armazenamento temporal externo, dashboards e
  alertas; as métricas atuais são deliberadamente locais ao processo.
- Medir e aprovar os SLOs propostos no runbook com tráfego real.
