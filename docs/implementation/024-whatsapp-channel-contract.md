# 024 — Contrato do canal WhatsApp

**Natureza:** RECOMMENDATION · **Decisões:** D-021

## Objetivo e problema

Permitir conversa/handoff sem criar catálogo, preço ou pedido paralelos fora do core.

## Impacto

- **Domínio:** Communications, Sales, Customer.
- **Entidades:** `ConversationRef`, `ChannelIdentity`, `Cart/Quote/Order` apenas por referência.
- **Banco:** no core, IDs externos/tenant/consent/handoff; mensagens completas ficam no serviço autorizado conforme retenção definida.
- **APIs:** service-to-core versionadas para catalog search, availability, quote, order status e handoff; autenticação machine-to-machine.
- **Eventos:** `conversation.started|handed-off`, eventos de order/payment/fulfillment alimentam notifications.

## Migration

Nenhuma; integração inicia por tenants opt-in e feature flag.

## Riscos, dependências e testes

- **Riscos:** tenant spoofing, replay de webhook, PII, catálogo divergente.
- **Dependências:** 015-017, 023, auth/integrations existentes.
- **Testes:** assinatura/webhook; M2M scope; tenant; retry; handoff; nenhum write direto no banco; contract tests.

## Ordem de implementação

1. contratos read-only. 2. webhook/inbox. 3. conversation refs. 4. quote/order commands. 5. notifications/handoff.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `docs/WHATSAPP_SERVICE_DESIGN.md`; `api/src/modules/integrations`; `api/src/modules/orders`  
**Concept:** desenho de WhatsApp  
**Evidence:** documentação já define serviço separado e core multi-tenant; decisões exigem core como fonte de verdade.

## Resultado da implementação

**FACT:** o core virou a fonte da verdade da credencial do canal, e ninguém mais.

**Project:** Floralist

**Path:** `api/src/modules/whatsapp/schemas/whatsapp-config.schema.ts`; `api/src/modules/whatsapp/whatsapp-config.service.ts`

**Concept:** configuração por loja + `resolve`

**Evidence:** a loja cadastra WABA, número, token e os nomes dos templates aprovados; o token é cifrado no **mesmo cofre** do token do gateway e **nunca volta** para a tela — ela só sabe que existe. O serviço de conversa chega com o `phoneNumberId` da mensagem em `GET /internal/whatsapp/resolve` e recebe `tenantHost`, token decifrado e templates. É o contrato inteiro: o serviço não guarda credencial de loja nenhuma, e desligar o canal é uma escrita neste documento — não um deploy do serviço.

Decisões de implementação:

- índice único **global** de `phoneNumberId`: um número atende uma loja só. Sem isso, a mensagem de um cliente poderia ser atribuída à loja errada — o pior erro possível num canal de venda. Loja sem número configurado fica com `null` e não disputa o índice;
- essa é a **única** leitura fora do escopo de tenant do módulo, e precisa ser: a mensagem chega antes de sabermos de quem ela é;
- `resolve` recusa loja suspensa, plano sem o recurso ou canal desligado — e **as três recusas têm a mesma resposta**, para que tentativa cega não descubra qual número pertence a quem;
- ativar exige WABA, número e token: ligar o canal sem credencial produziria conversa que nunca responde;
- número já usado por outra loja vira conflito legível, não erro de banco.

**FACT:** o serviço fala com o core por credencial de máquina, que não vale como sessão.

**Project:** Floralist

**Path:** `api/src/common/guards/service-token.guard.ts`; `api/src/common/decorators/service-only.decorator.ts`

**Concept:** `@ServiceOnly` + `ServiceTokenGuard`

**Evidence:** as rotas `/internal/*` exigem a credencial de serviço do ambiente, comparada em tempo constante, e **sem credencial configurada ficam fechadas** — canal desligado é o estado seguro. O token de serviço não é um JWT: apresentá-lo numa rota de admin resulta em 401, porque ele não passa pelo guard de papéis. Dois valores são aceitos (`CHANNEL_SERVICE_TOKEN` e `..._PREVIOUS`) para girar a credencial sem derrubar o serviço.

**FACT:** o core registra que existe uma conversa — nunca o que foi dito nela.

**Project:** Floralist

**Path:** `api/src/modules/whatsapp/schemas/conversation-ref.schema.ts`; `api/src/modules/whatsapp/conversations.service.ts`

**Concept:** `ConversationRef` e `ChannelIdentity`

**Evidence:** a referência guarda o contato, o número que atendeu, o consentimento (`unknown | granted | denied`, com data e origem), se um humano assumiu (`open ↔ handed_off`) e o último pedido — por referência. O conteúdo fica no serviço, com a retenção dele. É exatamente o que o negócio precisa saber: **se pode falar com aquela pessoa** e **em que mãos está a conversa**.

- uma referência por contato: a conversa reabre, não se multiplica;
- devolver ao robô é explícito. Enquanto um atendente estiver na conversa, uma nova mensagem do cliente **não** retoma o automático — nada pior do que um bot atropelando um atendimento humano em andamento;
- o contato **não entra no payload** dos eventos `conversation.started|handed-off`: eles podem sair por webhook, e o telefone de quem comprou não precisa atravessar essa fronteira;
- `ChannelIdentity` sobrevive às conversas: identificar de novo a cada atendimento faria a loja perguntar o nome de quem já comprou dez vezes.

### Limites preservados — e por quê o core não ganhou "APIs de canal"

O incremento pedia contratos de catálogo, disponibilidade, orçamento e status de pedido para o serviço. **Nenhum foi criado**, porque todos já existem e são públicos: `GET /products`, `POST /availability/quote`, `POST /orders` (com `idempotencyKey`) e `GET /orders/:id?token=`. O serviço os chama com `x-tenant-host`, o mesmo que a vitrine faz. Duplicá-los sob `/internal/*` criaria um segundo caminho de venda para manter em sincronia — que é precisamente o que D-021 proíbe.

Pelo mesmo motivo **não** há transporte novo de eventos para o serviço: o incremento 023 já entrega webhook por assinatura, com retry e DLQ. O serviço assina os eventos que quiser (`order.status_changed`, `conversation.*`) como qualquer parceiro.

Outros limites:

- o core não fala com a Meta: não valida `X-Hub-Signature-256`, não envia mensagem e não conhece a janela de 24h — isso é do serviço;
- não há catálogo Meta sincronizado, carrinho no canal, NLU nem broadcast;
- o canal não cria pedido por rota própria: ele usa o checkout público, com `idempotencyKey` derivada da conversa;
- o consentimento registrado aqui é o do canal; a base LGPD do core continua sendo a dela.

**FACT:** o canal é opt-in, do plano `pro` para cima, e cai sozinho no downgrade.

**Project:** Floralist

**Path:** `api/src/modules/tenants/plans.ts`; `api/src/modules/tenants/plan-reconciliation.service.ts`; `api/src/database/migrations/0030-whatsapp-channel.ts`

**Concept:** `allowWhatsapp`

**Evidence:** a flag nasce `false` no grátis e no essencial e `true` no pro/completo — cada conversa tem custo cobrado pela Meta, e uma loja que está só testando não deveria gerar essa despesa. `allowIntegrations` (só no completo) não servia: o canal é recurso pro. No downgrade, a reconciliação desliga a configuração, e o `resolve` recusa pelo plano de qualquer forma — a checagem na leitura é que fecha a porta, a reconciliação só evita deixar a loja com um canal aparentemente ligado. A migration cria **apenas índices**: nenhuma loja é ativada.

### Verificação

- guard: rota comum passa; credencial vigente e a anterior são aceitas; recusa sem cabeçalho, token errado, sem esquema Bearer e prefixo do token válido; sem credencial configurada a rota fica fechada;
- configuração: a tela nunca recebe o token, o segredo vai cifrado para o cofre da loja, ativar sem credencial completa é recusado, número de outra loja vira conflito;
- resolve: devolve host, token decifrado e templates; domínio próprio **verificado** é o host, o não verificado cai no subdomínio; número desconhecido, loja suspensa e plano sem o canal recusam com a **mesma** mensagem;
- conversas: primeira mensagem abre e publica, mensagem seguinte não abre outra nem republica, contato fora do payload, cliente identificado vira identidade, handoff registra motivo e publica, devolver ao robô limpa o handoff sem novo evento, consentimento e recusa ficam registrados com data e origem, pedido entra como referência, conversa inexistente é 404, falha ao publicar não derruba a conversa;
- migration reexecutada: índices criados, nenhuma loja ativada, mesmo número em duas lojas é recusado e lojas sem número não disputam o índice;
- e2e com replica set: configura o canal sem devolver o token; o serviço resolve e recebe o token decifrado; número desconhecido é 404; sem credencial (e com credencial errada) a rota interna é 401; a credencial de serviço **não** vale em `/whatsapp/config`; conversa registrada, reentrada não duplica, consentimento, handoff, pedido criado pelo **checkout público** e ligado à conversa, e a loja enxerga a conversa em handoff;
- container: migration aplicada, índices `tenantId_1` e `phoneNumberId_1` no lugar, zero configurações e zero conversas, rotas interna e de admin ambas 401 sem credencial.

### Rollout e rollback

- executar `0030-whatsapp-channel` antes de subir a aplicação nova;
- definir `CHANNEL_SERVICE_TOKEN` (mínimo 32 caracteres) **apenas** no ambiente onde o serviço de conversa existir. Sem ele, as rotas internas continuam fechadas e nada muda;
- girar a credencial: colocar o valor atual em `CHANNEL_SERVICE_TOKEN_PREVIOUS`, publicar o novo em `CHANNEL_SERVICE_TOKEN`, atualizar o serviço e então limpar o anterior;
- ligar loja a loja, depois que a Meta aprovar os templates daquela loja;
- rollback é desligar o canal na configuração (ou remover a credencial de serviço): as referências de conversa permanecem legíveis e nenhum pedido depende delas;
- acompanhar `conversation.handed-off` por motivo: handoff recorrente pelo mesmo motivo é um passo do fluxo que o serviço ainda não sabe resolver.
