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

## Evidência automatizada

- API unit: 15 testes passando.
- API e2e: 79 testes passando.
- Os testes cobrem rejeição acima do teto, paginação padrão, o contrato da
  exportação CSV por streaming, neutralização de fórmulas, autorização da
  plataforma, resumo global, navegação entre páginas, IDs de correlação,
  liveness/readiness, autorização das métricas e o contador de checkout.

## Ainda pendente no P1

- Aplicar `.lean()` nas leituras em que o contrato possa preservar `id` e
  transforms, medindo
  índices com `explain()` em staging.
- Playwright para fluxos críticos e axe para acessibilidade.
- Conectar os contadores a armazenamento temporal externo, dashboards e
  alertas; as métricas atuais são deliberadamente locais ao processo.
- Medir e aprovar os SLOs propostos no runbook com tráfego real.
- Criptografia de credenciais de pagamento e revogação/versionamento de sessão.
