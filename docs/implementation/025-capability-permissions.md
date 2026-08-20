# 025 — Permissões por capability/action

**Natureza:** RECOMMENDATION · **Decisões:** D-002, D-024

## Objetivo e problema

Substituir decisões novas baseadas apenas em papel amplo por capabilities explícitas e escopo opcional de filial.

## Impacto

- **Domínio:** Tenancy & Access.
- **Entidades:** `Role`, `PermissionGrant`, `AdminUser`.
- **Banco:** grants tenant-scoped; seed de roles atuais para capabilities equivalentes.
- **APIs:** decorators/guard; endpoints de equipe passam a ler/escrever grants; contratos antigos continuam durante transição.
- **Eventos:** `access.role.updated`, `access.permission-granted|revoked`.

## Migration

Mapear roles atuais para matriz default; negar apenas capabilities novas até validação do backfill; migration idempotente.

## Riscos, dependências e testes

- **Riscos:** lockout, privilege escalation, branch bypass.
- **Dependências:** nenhuma; consumers de 009/014/018-024 adotam depois.
- **Testes:** matriz endpoint×capability; tenant/branch; deny default; superadmin/impersonation; migration; audit.

## Ordem de implementação

1. catálogo de capabilities. 2. grants. 3. backfill. 4. guard/decorator. 5. migrar endpoints por módulo.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/common/guards/roles.guard.ts`; `api/src/modules/users`; `api/src/modules/auth`  
**Concept:** autorização atual  
**Evidence:** existem roles guard, users e auth globais; capability grants não foram observados.

## Resultado da implementação

**FACT:** dar uma permissão deixou de exigir promover alguém a dono da loja.

**Project:** Floralist

**Path:** `api/src/common/access/capabilities.ts`; `api/src/modules/access/schemas/permission-grant.schema.ts`; `api/src/modules/access/access.service.ts`

**Concept:** capability + `PermissionGrant`

**Evidence:** uma capability é uma **decisão de negócio** ("pode estornar", "pode conferir estoque"), não uma rota. O papel continua definindo o conjunto padrão e a concessão por usuário o ajusta: efetivo = padrão do papel **mais** o concedido **menos** o negado. Negar vence — uma decisão explícita da loja não pode ser desfeita por um padrão. Só existe registro quando alguém decidiu algo; o silêncio é o padrão do papel, não uma linha por combinação possível.

**FACT:** ninguém ganhou nem perdeu acesso ao aplicar isto.

**Project:** Floralist

**Path:** `api/src/common/access/capabilities.ts`; `api/src/database/migrations/0031-capability-permissions.ts`

**Concept:** matriz padrão idêntica ao acesso de hoje

**Evidence:** `master` tem todas; `gerente` tem todas menos `team.manage` (exatamente o que ele já podia fazer no painel); `caixa` tem só `pos.operate`; `superadmin` passa por definição. A migration cria **apenas o índice** — nenhuma concessão é escrita.

Decisão relevante: o backfill que o incremento pede (mapear os papéis atuais para capabilities) é a **matriz em código**, não linhas no banco. O conjunto padrão é a *definição* do papel; materializá-lo como grants congelaria o acesso de hoje em dados que nenhuma versão futura conseguiria corrigir — e ainda produziria uma linha por usuário × capability para dizer o que já estava dito.

**FACT:** revogar vale na hora, e ninguém consegue se trancar do lado de fora.

**Project:** Floralist

**Path:** `api/src/common/guards/capability.guard.ts`; `api/src/modules/access/access.service.ts`

**Concept:** `@RequireCapability` + travas de lockout

**Evidence:** o guard lê as concessões **a cada request**, de propósito: cache de permissão significa que revogar acesso só vale daqui a pouco, e "daqui a pouco" é justamente o intervalo em que alguém revoga com pressa. As rotas adotadas são de painel, de baixo volume, e a leitura é por índice único.

Duas travas contra lockout, ambas testadas: ninguém altera as **próprias** permissões, e o `master` não pode perder `team.manage`. Sem elas, um clique deixaria a loja sem quem pudesse desfazê-lo. Remover um membro apaga as decisões dele, para que um usuário novo não herde a negação de um antigo.

**FACT:** o papel continua valendo; a capability só decide o que aquela pessoa faz.

**Project:** Floralist

**Path:** `api/src/modules/orders/orders.controller.ts`; `api/src/modules/settings/settings.controller.ts`; `api/src/modules/production/production.controller.ts`

**Concept:** adoção incremental

**Evidence:** `@Roles` não saiu de lugar nenhum — as duas camadas convivem, e rota sem `@RequireCapability` continua autorizada só pelo papel. Adotaram a capability as ações em que uma loja real quer separar responsabilidade: estorno (`orders.refund`), conferência de estoque (`inventory.reconcile`), fila de montagem (`production.manage`), configurações (`settings.manage`), textos de comunicação (`communications.manage`), canal (`channel.manage`), integrações (`integrations.manage`), orçamentos personalizados (`quotes.manage`) e equipe (`team.manage`). O restante do painel migra módulo a módulo, sem pressa e sem big bang.

### Limite consciente: sem escopo de filial

O incremento previa escopo opcional de filial no grant. **Não foi implementado**, e o campo não existe. Nada no core carrega filial na request: local de estoque existe, mas pedido, montagem e configuração não referenciam um. Um grant "pode estornar **na filial A**" seria uma promessa que a verificação não tem como cumprir — o guard concederia acesso global e a loja acreditaria ter limitado. É exatamente o "branch bypass" da lista de riscos, e um campo que não filtra é pior do que campo nenhum. Quando a filial existir como dimensão da request, o grant ganha o escopo e o guard passa a compará-lo.

Outros limites:

- não há papéis customizados: o papel continua sendo um dos quatro, e a personalização é por pessoa;
- o painel web ainda não tem tela de permissões — o contrato está publicado (`GET /permissions/catalog`, `GET|PUT|DELETE /users/:id/permissions`);
- `GET /users/me/permissions` existe para a interface esconder o que a pessoa não pode fazer; esconder não é autorizar, e a decisão continua no servidor.

### Verificação

- guard: rota sem capability continua valendo pelo papel (e nem consulta concessão), autoriza quem tem, nega admin da loja que não tem, superadmin passa sem consulta, request sem usuário é negada, e a consulta acontece a cada request;
- serviço: padrão do gerente é o acesso de hoje menos a equipe, caixa só opera o PDV, conceder adiciona, negar vence o padrão até para o `master`, superadmin não consulta concessão, **sessão de suporte carrega as negações do dono que ela representa**, conceder e revogar publicam os eventos, ninguém altera as próprias permissões, o proprietário não perde a gestão da equipe (mas um gerente perde a que recebeu), superadmin não é alvo, resetar devolve ao padrão, remover o membro apaga as decisões, falha ao publicar não desfaz a decisão;
- migration reexecutada: nenhuma concessão criada para quem já existe; uma decisão por usuário e capability, com outras combinações ainda cabendo;
- e2e com replica set: o gerente novo tem o padrão do papel (sem `team.manage`); negar `settings.manage` fecha o `PUT /settings` **na mesma sessão e no mesmo papel**, com o resto do painel aberto; voltar ao padrão devolve a ação na hora; conceder `team.manage` abre a rota de permissões para o gerente; o proprietário não pode perder a gestão da equipe; catálogo legível; rotas exigem autenticação;
- container: migration aplicada, índice único no lugar, **zero concessões** — o acesso continua exatamente o de antes.

### Rollout e rollback

- executar `0031-capability-permissions` antes de subir a aplicação nova;
- não há flag: sem concessão cadastrada, o comportamento é idêntico ao anterior, então o rollout é silencioso por construção;
- rollback da aplicação volta ao papel puro; as concessões ficam guardadas e voltam a valer quando a versão nova subir de novo;
- acompanhar `access.permission-revoked`: revogação repetida da mesma capability para papéis inteiros é sinal de que a matriz padrão precisa mudar — o ajuste é no código, não em dezenas de linhas de concessão.
