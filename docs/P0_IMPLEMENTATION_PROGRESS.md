# P0 — progresso de implementação

Atualizado em 2026-07-23.

## Concluído neste lote

- Next.js atualizado de 16.2.6 para 16.2.11.
- Dependências web/API atualizadas e overrides transitivos documentados.
- `pnpm audit --prod`: zero vulnerabilidades conhecidas nas duas árvores.
- Auditoria de dependências de produção adicionada como gate do CI.
- Cancelamento passou a usar compare-and-swap de status.
- Estorno de estoque e movimento de auditoria ocorrem na mesma transação.
- Estados de pedido não podem regredir; repetição da mesma transição é
  idempotente.
- Estado financeiro foi separado do estado de fulfillment.
- Webhook confere valor, é monotônico e não sobrescreve operação humana.
- Divergências financeiras ficam marcadas no pedido e visíveis no painel.
- Pedido é persistido antes da chamada ao Mercado Pago.
- Chamadas ao Mercado Pago têm timeout de oito segundos.
- Checkout aceita chave idempotente gerada pelo navegador; retries concorrentes
  retornam o mesmo pedido.
- A criação da cobrança possui estado, tentativas, lease e backoff persistidos;
  retry do navegador ou worker retoma o mesmo pedido e a mesma operação no
  gateway.
- Mercado Pago configurado falha fechado por padrão. Pix direto só é usado
  quando a loja habilita explicitamente a contingência e possui chave Pix.
- O trilho efetivo, a ativação da contingência e o motivo sanitizado ficam
  visíveis no pedido, na auditoria e nas métricas operacionais.
- Último uso de cupom é conquistado por atualização atômica.
- JWT de usuário de loja falha fechado quando nenhum tenant é resolvido.
- Mutações administrativas no BFF rejeitam `Origin` de outro host e exigem
  token CSRF double-submit, host-only e vinculado à sessão do painel.
- O seed em produção exige habilitação explícita, conta não-demo e senha forte;
  o Compose de produção não fornece mais credenciais administrativas padrão.
- Analytics só carrega após aceite; é possível recusar e retirar a escolha.
- Páginas de privacidade foram criadas para lojas e plataforma.
- Índices de pedidos por tenant/data/status e idempotência foram adicionados.
- Em produção, falta de suporte a transação gera 503 em vez de gravação
  parcial.
- Webhooks do Mercado Pago são persistidos em inbox por tenant antes do
  processamento.
- A inbox usa índice único, lease de 60 segundos e retry exponencial entre 30
  segundos e uma hora; entregas repetidas não criam eventos duplicados.
- Um replay automático roda a cada minuto e recupera falhas ou workers
  interrompidos.
- Pagamentos pendentes são consultados diretamente no Mercado Pago a cada dez
  minutos, mesmo quando o webhook não chega.
- IDs inválidos são descartados antes de ocupar espaço na inbox; status, valor
  e referência continuam sendo relidos da API autenticada do gateway.
- Cancelar um pedido pago solicita reembolso integral ao Mercado Pago antes de
  alterar o status local ou devolver o estoque.
- Reembolsos usam chave idempotente estável por pedido, lease distribuído,
  tentativas com backoff e recuperação automática após timeout ou queda.
- Falha no gateway mantém pedido e estoque inalterados; a exceção financeira e
  o motivo sanitizado aparecem no painel para retry seguro.
- Resultado, tentativas, ID do reembolso e datas ficam persistidos no pedido e
  as conclusões/falhas entram na trilha de auditoria.
- Checkout e mudanças de status gravam eventos na outbox dentro da mesma
  transação do pedido.
- O worker da outbox executa ledger, notificações e e-mail em etapas marcadas,
  com lease, backoff e retomada a cada dez segundos.
- Falha de SMTP não repete o ledger nem notificações já concluídas; movimentos
  de venda também possuem chave de origem única por tenant.
- Eventos processados ficam disponíveis por 30 dias para diagnóstico, sem
  duplicar PII do cliente no payload.

## Evidência automatizada

- API unit: 25 testes passando.
- API e2e: 84 testes passando.
- Browser E2E/a11y: 4 cenários passando.
- Inclui concorrência de cancelamento, cupom, idempotência e reconciliação de
  webhook, deduplicação da inbox, reembolso integral, inicialização retomável
  da cobrança, fallback apenas por política explícita, retry manual e
  recuperação automática após falha transitória, persistência da outbox e
  retomada por etapa sem ledger duplicado, teto de paginação e exportação CSV
  incremental.
- Web type-check, lint e build passando.
- Playwright cobre checkout real, login administrativo e WCAG A/AA em cinco
  superfícies, incluindo viewport móvel, e comprova 403 para mutação
  autenticada sem token CSRF.
- API lint e build passando.
- Validação de shell do workflow e imagens do Compose passando.

## P0 ainda pendente

- Autenticação/criptografia do MongoDB e backup externo obrigatório dependem de
  credenciais e migração da infraestrutura.
- Revisão jurídica final dos textos de privacidade, termos, retenção e bases
  legais.

## Observação de implantação

O schema adiciona campos e índices compatíveis com documentos antigos. Antes de
publicar, valide a criação do índice parcial
`{ tenantId: 1, idempotencyKey: 1 }`, do índice único da inbox
`{ tenantId: 1, providerPaymentId: 1 }`, do índice de reconciliação e do índice
de recuperação de inicialização de pagamentos e reembolsos, do índice único da
outbox e de `stockmovements.sourceKey` em staging. Confirme também que o Mongo
está como replica set PRIMARY. Faça backup antes de qualquer migração
operacional.
