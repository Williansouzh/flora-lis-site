# 021 — Política e consentimento de substituição

**Natureza:** RECOMMENDATION · **Decisões:** D-015

## Objetivo e problema

Impedir troca floral silenciosa e permitir alternativas controladas por aparência, custo e consentimento.

## Impacto

- **Domínio:** Floral Design, Sales, Production.
- **Entidades:** `SubstitutionPolicy`, `SubstitutionOption`, `CustomerConsent`, `OrderResolution`.
- **Banco:** policy versionada; Order snapshot de escolha (`exact|preapproved|ask_me`); resolução referencia itens/lotes.
- **APIs:** produto/checkout coletam opção; admin propõe/aplica; endpoint público autenticado por token aprova/rejeita.
- **Eventos:** `substitution.proposed|approved|rejected|applied`.

## Migration

Pedidos antigos assumem `ask_me`; não autorizar automaticamente. Composições sem policy são exact.

## Riscos, dependências e testes

- **Riscos:** token exposto, aprovação tardia, substituto mais caro, comunicação perdida.
- **Dependências:** 003, 006, 019. A tarefa 023 é dependência apenas do rollout de mensagens confiáveis, não do núcleo de policy/consentimento.
- **Testes:** policy/version; token/expiry; idempotência; limites de custo; audit; nenhum apply sem consentimento válido.

## Ordem de implementação

1. policy. 2. snapshot checkout. 3. proposta. 4. aprovação. 5. aplicação/OrderResolution.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `order-resolution.service.ts`  
**Concept:** substituição atual  
**Evidence:** OrderResolution já registra substitution append-only; não existe policy/consentimento anterior à aplicação.

## Resultado da implementação

**FACT:** nenhuma substituição é aplicada sem autorização válida.

**Project:** Floralist

**Path:** `api/src/modules/substitution/substitution.service.ts`; `api/src/modules/substitution/schemas/substitution-proposal.schema.ts`

**Concept:** proposta com consentimento

**Evidence:** a troca vira uma `SubstitutionProposal` com estado próprio (`proposed → approved | rejected | expired → applied`). Aplicar só é possível **a partir de `approved`**, numa escrita condicional — é aí que a regra fica gravada em uma linha, e não espalhada em validações. Pedido fechado como `exact` recusa a proposta na origem; a loja **não pode aprovar** no lugar de quem escolheu `ask_me`.

Decisões de implementação:

- o modo vive no pedido (`exact | preapproved | ask_me`) e é **congelado na proposta**: mudar a política depois não reinterpreta o que o comprador autorizou;
- `preapproved` vale até o teto de encarecimento da política; acima dele volta a exigir resposta — "equivalente" precisa de um limite escrito, senão vira desculpa;
- o token de resposta é guardado **em hash**: o link vai para o comprador, o banco guarda só a marca dele. Token errado e proposta sem token devolvem a mesma resposta, para que tentativa cega não descubra qual dos dois errou;
- o endpoint público de consentimento tem limite de tentativas por minuto;
- proposta sem resposta **expira** por varredura e o pedido segue como estava — silêncio nunca vira permissão.

**FACT:** a política é versionada e a decisão fica auditável no pedido.

**Project:** Floralist

**Path:** `api/src/modules/substitution/schemas/substitution-policy.schema.ts`; `api/src/modules/orders/substitution-orchestrator.service.ts`

**Concept:** política e resolução

**Evidence:** `GET/PUT /substitution-policy` lê e publica versões (modo padrão, teto de custo pré-aprovado, prazo de resposta); publicar uma nova versão desativa a anterior sem apagá-la, e cada proposta guarda sob qual versão foi decidida. Ao aplicar, a troca vira uma `OrderResolution` append-only no pedido — o produto entregue é o mesmo, e o que mudou foi o insumo dentro dele.

- o módulo de substituição **não conhece pedidos**: quem sabe o que o comprador autorizou e quanto vale o item é o lado de Sales, e é lá que a composição acontece;
- propor e aplicar geram registro de auditoria com actor e IP.

**FACT:** pedido antigo não autorizou nada.

**Project:** Floralist

**Path:** `api/src/database/migrations/0027-substitution-consent.ts`

**Concept:** backfill conservador

**Evidence:** a migration marca como `ask_me` todo pedido sem escolha e **respeita** quem já tinha uma. Tratar silêncio como permissão é exatamente o que D-015 proíbe. Composição sem alternativa cadastrada segue exata na prática: não há o que propor.

### Limites preservados

- não há catálogo de alternativas por linha de receita: quem escolhe o substituto é o operador, e a política limita o custo, não a espécie;
- o envio do link de consentimento (e-mail/WhatsApp) fica com o incremento 023 — aqui o token volta uma única vez na resposta da proposta;
- aplicar a troca **não** consome material nem ajusta preço: consumo é 020 e diferença de valor é decisão comercial;
- PDV não participa: venda de balcão sai pronta;
- a vitrine ainda não coleta o modo — o campo é opcional no checkout e o padrão é perguntar.

### Verificação

- serviço: pedido exato recusa; `ask_me` gera token e prazo; pré-aprovado dentro do teto nasce aprovado sem token; acima do teto volta a perguntar; replay não devolve token novo; token errado recusado; resposta tardia expira em vez de valer; proposta já respondida não muda; loja não aprova por quem pediu para ser perguntado; loja pode recusar; aplicar sem aprovação é recusado;
- migration reexecutada: pedido antigo vira `ask_me`, escolha existente é respeitada, unicidade da proposta;
- e2e com replica set: pedido exato recebe 409; proposta `ask_me` devolve token; aplicar antes do consentimento dá 409; aprovação da loja dá 409; token errado dá 400; consentimento do comprador aprova; aplicação registra a resolução no pedido; política exige autenticação;
- container: migration aplicada, **89 pedidos assumiram "perguntar antes"** e nenhum ficou com outro modo.

### Rollout e rollback

- executar `0027-substitution-consent` antes de subir a aplicação nova;
- o fluxo é opt-in por operação: sem proposta criada, nada muda;
- rollback da aplicação preserva propostas e política — nenhuma troca é desfeita por isso;
- acompanhar `substitution.rejected` e propostas expiradas: recusa recorrente indica catálogo prometendo o que a bancada não tem.
