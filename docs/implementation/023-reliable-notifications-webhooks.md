# 023 — Entregas confiáveis de notificações e webhooks

**Natureza:** RECOMMENDATION · **Decisões:** D-008, D-022

## Objetivo e problema

Persistir template version, tentativa, provider response sanitizada, retry e DLQ para cada mensagem/integração.

## Impacto

- **Domínio:** Communications, Integrations.
- **Entidades:** `Notification`, `TemplateVersion`, `DeliveryAttempt`, `WebhookSubscription`.
- **Banco:** novas coleções tenant-scoped, idempotency/event IDs, nextAttemptAt/lease/DLQ.
- **APIs:** admin de templates e delivery logs; webhook subscriptions somente interno inicialmente.
- **Eventos:** consome eventos do core; emite `notification.delivered|failed`, `webhook.delivered|dead-lettered`.

## Migration

Cadastrar templates default versionados a partir de settings; não backfill de e-mails já enviados.

## Riscos, dependências e testes

- **Riscos:** mensagem duplicada, segredo exposto, retry storm, SSRF em webhook.
- **Dependências:** outbox atual; 007 para padrão idempotente.
- **Testes:** lease concorrente; retry/backoff/DLQ; assinatura; SSRF allow/deny; redaction; template snapshot; tenant.

## Ordem de implementação

1. notification/attempt. 2. worker. 3. templates. 4. delivery log. 5. webhook transport/assinatura.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/notifications`; `api/src/modules/outbox`; `api/src/modules/settings/schemas/settings.schema.ts`  
**Concept:** comunicação atual  
**Evidence:** há channels e templates configuráveis, mas não delivery attempts/webhook subscriptions persistidos observados.

## Resultado da implementação

**FACT:** a mensagem devida ao cliente virou um registro com ciclo próprio.

**Project:** Floralist

**Path:** `api/src/modules/communications/schemas/notification.schema.ts`; `api/src/modules/communications/notification-delivery.service.ts`

**Concept:** `Notification` com tentativa, backoff e DLQ

**Evidence:** o e-mail de pedido passa a nascer como registro (`pending → delivered | failed → dead`) com lease por documento, tentativa contada e prazo próprio. Antes, um SMTP fora do ar **reprocessava o pedido inteiro** na outbox; agora o evento de negócio conclui e a mensagem carrega o próprio reenvio. Depois de cinco tentativas ela para em `dead` — com o motivo da última —, em vez de sumir.

Decisões de implementação:

- a notificação **não guarda PII**: nem endereço completo nem corpo renderizado. O destinatário é lido do pedido na hora do envio (é lá que ele já precisa estar) e o log fica com `lo***@example.com`;
- o motivo da falha passa por sanitização que remove token e e-mail antes de ser gravado;
- cada tentativa vira um `DeliveryAttempt` append-only com duração e resposta truncada, retido por 30 dias: é diagnóstico, não fato de negócio;
- o envio usa o caminho **inline** do SMTP (não a fila BullMQ) para que a falha seja observável aqui — duas filas de retry sobre a mesma mensagem produziriam envio duplicado.

**FACT:** o texto que sai é sempre o de uma versão publicada, e dá para saber qual.

**Project:** Floralist

**Path:** `api/src/modules/communications/schemas/notification-template.schema.ts`; `api/src/modules/communications/notification-templates.service.ts`

**Concept:** `NotificationTemplate` versionado

**Evidence:** editar o texto **publica a próxima versão**; a anterior fica inativa mas legível, e cada notificação aponta para a versão que o cliente de fato recebeu. Reenviar uma mensagem antiga usa o texto de então, não o de hoje. Publicar valida as variáveis contra a lista da chave: `{{statusLabel}}` em uma confirmação de pedido é recusado na tela, e variável sem valor vira vazio — `{{customerName}}` cru nunca chega ao comprador.

**FACT:** cada endpoint tem a própria fila de entrega, com assinatura e DLQ.

**Project:** Floralist

**Path:** `api/src/modules/communications/webhook-dispatcher.service.ts`; `api/src/modules/communications/schemas/webhook-delivery.schema.ts`

**Concept:** `WebhookSubscription` + `WebhookDelivery`

**Evidence:** o evento gera uma entrega **por assinatura**, idempotente por `(assinatura, evento)`, assinada com HMAC-SHA256 sobre o corpo e cabeçalhos de entrega/tentativa. `IntegrationsService.deliver` deixou de fazer requisição: ele registra e volta. Um parceiro fora do ar não segura mais o outro nem o pedido; depois de seis tentativas a entrega morre em `dead` e publica `webhook.dead-lettered`. Três falhas seguidas marcam o endpoint como instável — sem desativá-lo por conta própria, porque desligar a integração de alguém é decisão da loja.

Decisões de implementação:

- eventos `webhook.*` **não** são propagados: entregar o resultado de uma entrega geraria outra entrega, sem fim;
- `webhook.delivered` fica apenas no log de entrega. Publicá-lo dobraria o volume da outbox para dizer que deu certo — o que precisa de atenção é a DLQ;
- a checagem de destino (HTTPS obrigatório, sem credenciais na URL, sem IP privado, link-local ou metadados de nuvem) virou função compartilhada e roda **antes de cada requisição**, não só ao salvar: uma URL salva antes das regras não passa a ser entregue por isso;
- o segredo continua no mesmo cofre e com o mesmo contexto de cifragem da tela de integrações — a assinatura herdou a chave existente, sem rotação forçada.

**FACT:** o texto que a loja já tinha escrito virou versão 1, e nada do que foi enviado foi reconstruído.

**Project:** Floralist

**Path:** `api/src/database/migrations/0029-reliable-delivery.ts`

**Concept:** importação conservadora

**Evidence:** cada `messageTemplate` não vazio de Settings vira a versão 1 da loja (`source: 'store'`); quem nunca escreveu recebe o padrão da plataforma. O webhook configurado vira assinatura **apenas se tiver URL e segredo** — sem segredo não haveria como assinar. E-mail já enviado não vira registro de entrega retroativo: não há como saber se chegou, e inventar "entregue" é pior do que não ter o dado.

### Limites preservados

- só o e-mail está no canal: WhatsApp é o incremento 024;
- os textos versionados cobrem o assunto e a abertura da mensagem; o restante do e-mail (itens, total, botão) continua no template HTML da plataforma;
- `occasionReminder` e `abandonedCart` são versionados junto, mas quem os envia continua sendo o fluxo de outreach atual — este incremento não mudou quando eles saem;
- a assinatura de webhook continua **uma por loja**, espelhada da tela de integrações: múltiplos endpoints existem no modelo, mas não há CRUD público para eles;
- a fila de e-mail (BullMQ) segue atendendo todo o restante das mensagens; só as duas do pedido passaram a ter registro próprio;
- não há reenvio manual pela tela: o log mostra o estado, e a varredura reenvia até a DLQ.

### Verificação

- textos: renderização substitui as variáveis, variável sem valor vira vazio, publicação valida a lista da chave e recusa `{{statusLabel}}` na confirmação;
- notificações: registro com a versão do texto e entrega, envio usa a **versão registrada** e não a vigente, pedido sem e-mail não vira mensagem, sem lease não envia, falha reagenda sem vazar e-mail nem token, quinta falha vai para a DLQ e publica `notification.failed`, aviso de status usa o status congelado, falha ao publicar o resultado não desfaz a entrega;
- webhooks: assinatura HMAC conferida byte a byte, evento `webhook.*` não propaga, erro do parceiro guarda o status e reagenda, três falhas marcam o endpoint instável, sexta tentativa vai para a DLQ, sem lease não entrega, assinatura desativada encerra a entrega, endereço privado é recusado antes da requisição, segredo não aparece no motivo;
- SSRF: aceita HTTPS público; recusa HTTP, credenciais na URL, `localhost`, `127.0.0.1`, `10.x`, `192.168.x`, `172.16-31.x`, `169.254.169.254`, `metadata.google.internal`, `.internal` e IPv6 `fd00::`/`fe80::`;
- outbox: os 45 testes existentes seguem válidos com a entrega delegada, agora passando o id do evento como chave de idempotência da entrega;
- migration reexecutada: quatro chaves por loja uma única vez, texto em branco não conta como escolha, webhook sem segredo não vira assinatura, nenhuma entrega ou notificação retroativa, índices de unicidade e retenção;
- e2e com replica set: publicar texto com variável inválida dá 400, publicar válido cria a versão seguinte e mantém uma única ativa; SMTP falhando deixa o **evento processado** e a mensagem em `failed`, e o reenvio entrega sem repetir ledger nem notificação; o log mostra a mensagem com a versão usada, sem o endereço do cliente; log e textos exigem autenticação;
- container: migration aplicada, **24 versões 1 criadas em 6 lojas** (nenhuma tinha texto próprio), nenhuma chave com duas versões ativas, nenhum endpoint a importar nesta base.

### Rollout e rollback

- executar `0029-reliable-delivery` antes de subir a aplicação nova;
- não há flag: o caminho novo substitui o envio inline do worker. O rollback é a versão anterior da aplicação — as mensagens já registradas ficam legíveis e o worker volta a enviar direto;
- acompanhar `notification.failed` e `webhook.dead-lettered`: os dois são fila parada, não estatística. Endpoint em `failing` por dias é integração abandonada, e vale desativá-la pela tela;
- o e-mail passou a ser enviado fora da fila BullMQ para essas duas mensagens: se o SMTP ficar lento, o efeito aparece no tempo do tick da outbox, não na venda.
