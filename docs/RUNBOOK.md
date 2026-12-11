# Runbook de operação

Procedimentos que precisam existir por escrito porque só são consultados sob
pressão. Leia o de backup **antes** de precisar dele.

---

## 1. Banco de produção: MongoDB Atlas

Desde 31/07/2026 a produção usa o Atlas (`MONGODB_URI` no `.env`); o compose
não tem mais Mongo local. O Atlas é sempre replica set, o que habilita as
transações multi-documento do checkout. Se o log da API mostrar
`MongoDB sem replica set`, a URI aponta para o lugar errado: em produção,
checkout, cancelamento e outras operações transacionais falham com HTTP 503
nesse estado — de propósito, porque pedido, cupom e estoque parcialmente
gravados não são recuperáveis.

O backup do próprio Atlas só existe a partir do tier dedicado (M10+); o M0 não
tem nenhum. Confira o tier e, se for dedicado, ative Cloud Backup com PITR.
Isso NÃO substitui a seção 2: lá está a cópia que fica fora do Atlas.

---

## 2. Backup

Automático: o deploy sobe os serviços de backup num **segundo passo**, depois
da aplicação. Eles fazem `mongodump` do Atlas a cada `BACKUP_INTERVAL_HOURS`
(default 6h) no volume `backups-data`, e o `backup-sync` copia para o S3 a cada
hora. O dump não usa `--oplog` (o Atlas não dá acesso ao oplog ao usuário da
aplicação), então não é um snapshot atômico entre coleções; restauração
point-in-time é papel do PITR do Atlas.

Ficam no profile `backup` de propósito: `compose pull` e `up` abortam por
inteiro quando UMA imagem não resolve, e uma tag errada num sidecar de backup
já impediu a subida do site. Fora do `up` padrão, isso não pode se repetir — se
o backup falhar, o deploy segue e o CI emite um aviso.

```bash
# Subir/reiniciar manualmente
docker compose -f docker-compose.prod.yml --profile backup up -d

# Conferir que estão de pé (o `ps` padrão NÃO os mostra)
docker compose -f docker-compose.prod.yml --profile backup ps
```

> **Defina `BACKUP_S3_BUCKET` no `.env`.** Sem ele o backup existe apenas nesta
> instância e desaparece junto com ela — que é exatamente o cenário do qual o
> backup deveria proteger.

```bash
# O que existe hoje
./scripts/restore-mongo.sh --list

# Ver os logs do serviço
docker compose -f docker-compose.prod.yml --profile backup logs --tail=50 backup backup-sync
```

### Teste de restauração (trimestral)

Um backup nunca restaurado não é backup. O `--dry-run` não altera nada, mas só
prova que o arquivo abre:

```bash
./scripts/restore-mongo.sh --dry-run flora-lis_20260721_030000.archive.gz
```

O teste que vale é restaurar de verdade num cluster de ensaio (um M0 gratuito
basta). Com `RESTORE_URI`, a produção não é tocada e `api`/`web` seguem no ar:

```bash
RESTORE_URI='mongodb+srv://usuario:senha@ensaio.mongodb.net/flora-lis' \
  ./scripts/restore-mongo.sh flora-lis_20260721_030000.archive.gz
```

Depois compare a contagem de `tenants`, `orders` e `products` com a produção e
registre a data do ensaio.

Se o dump não estiver no volume (instância nova), o script o baixa de
`s3://$BACKUP_S3_BUCKET/mongo/` antes de restaurar.

### Restauração real

**Destrutivo — atinge TODAS as lojas.** O script pede confirmação digitada,
salva um dump do estado atual no volume (`pre-restore_*.archive.gz`) e para
`api`/`web` durante a operação.

```bash
./scripts/restore-mongo.sh flora-lis_20260721_030000.archive.gz
```

Depois: conferir `/api/v1/health/ready` dentro do container e abrir uma loja real
antes de liberar acesso.

---

## 3. Saúde, logs e métricas operacionais

Os probes têm objetivos diferentes:

- `GET /api/v1/health/live`: o processo Node responde; não reinicie a API apenas
  porque o Mongo ficou temporariamente indisponível.
- `GET /api/v1/health/ready`: faz um ping no Mongo e devolve HTTP 503 quando a API
  deve sair de rotação.
- `GET /api/v1/health`: alias do readiness.

Como a API não publica porta no host, diagnostique pela rede do Compose:

```bash
docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  exec -T api wget -qO- http://localhost:4000/api/v1/health/ready
```

Logs da API são JSON em produção. O `requestId` da resposta pode ser buscado
diretamente:

```bash
docker compose -f docker-compose.prod.yml logs api |
  grep '"requestId":"ID-DA-RESPOSTA"'
```

`GET /api/v1/operations/metrics` exige JWT de superadmin. Ele expõe volume em voo,
erros 4xx/5xx, duração por rota, memória e os fluxos de checkout/webhook. Os
contadores são locais ao processo e zeram em restart; não servem como histórico.

Os `warn`/`error`/`fatal` do logger da API também vão para a coleção `applogs`
(TTL de 14 dias), lida pela tela **Logs do sistema** (`/admin/plataforma/logs`,
só superadmin) e por `GET /api/v1/operations/logs`. Cada entrada leva loja e
request ID, então dá para partir do `X-Request-ID` de um erro reportado. Para
desligar a gravação sem deploy de código: `APP_LOG_PERSIST=false`.

SLOs iniciais para validar por 30 dias antes de assumir compromisso comercial:

- disponibilidade da vitrine: 99,9%;
- disponibilidade do checkout (`POST /api/v1/orders`, excluindo 4xx): 99,5%;
- readiness da API: 99,9%;
- nenhum webhook/reembolso em estado `failed` além do limite do backoff.

Alertas externos mínimos: consumo de 50% e 100% do error budget, readiness
indisponível por 2 minutos, taxa 5xx do checkout acima de 2% por 5 minutos,
inbox/outbox/reembolso sem progresso e ausência de backup externo. Sentry cobre
exceções, mas não substitui esses monitores nem o armazenamento temporal.

### Core Web Vitals (RUM) e budget de bundle

Como o deploy é self-hosted, o navegador envia LCP/INP/CLS/FCP/TTFB por rota
para `POST /api/vitals` (web), que emite um log estruturado
`{"type":"web-vital",...}` tenant-tagueado e sem PII. Para observar:

```bash
docker compose -f docker-compose.prod.yml logs web | grep '"type":"web-vital"'
```

Um coletor externo pode agregar esses logs para dashboards de p75 por rota; a
taxonomia de métricas de produto está em `docs/METRICS_TAXONOMY.md`.

O CI roda `pnpm budget:check` após o build do web: falha se o JS cliente
(gzip) passar dos tetos de `bundle-budget.json`. Subir um teto é uma mudança
deliberada — faça no mesmo PR que justifica o aumento, nunca para "destravar" o
build.

**A medição é por público** (desde 2026-07-27):

| Teto | O que mede | Por quê |
| --- | --- | --- |
| `storefrontKb` | União dos chunks de todas as rotas públicas | É o que um visitante pode baixar navegando a loja — o número que move Core Web Vitals. Defenda com rigor. |
| `adminExtraKb` | Chunks que só as rotas `/admin` trazem | JS de sessão autenticada, aberto uma vez por lojista. Folga maior de propósito. |
| `largestChunkKb` | Maior arquivo isolado em uso | Impede que um único chunk domine o carregamento. |

O gate lê `.next/diagnostics/route-bundle-stats.json` (emitido pelo build) para
saber qual chunk pertence a qual rota. Duas consequências práticas:

- **Chunk órfão não conta mais.** `.next/static/chunks` acumula arquivos de
  builds anteriores. A versão antiga do gate somava a pasta inteira, então o
  total crescia a cada build sem que nada tivesse piorado — foi assim que ~40 KB
  de regressão real da vitrine passaram batido (o arquivo dizia 737 KB quando a
  medida limpa já era 779 KB). Ainda assim, para comparar dois commits, rode
  `rm -rf .next` antes de cada build: o cache muda o *chunking* e as medidas
  ficam incomparáveis.
- **Se o Next mudar o formato desse diagnóstico, o gate falha em vez de passar.**
  A mensagem diz o que ajustar. Um gate que se desliga sozinho na atualização do
  framework é pior que gate nenhum.

### Contrato e descontinuação da API

Novos consumidores devem usar somente `/api/v1/*`. As rotas históricas
`/api/*` atendem durante a migração, devolvem `Deprecation: true`,
`Sunset: Sun, 31 Jan 2027 23:59:59 GMT` e um `Link` para a sucessora. Antes de
remover a compatibilidade, confirme nos logs que não existe tráfego legado por
30 dias e comunique integrações externas.

O Swagger em `/api/docs` e o JSON em `/api/openapi/v1.json` usam o contrato
commitado em `api/openapi/v1.json`. Toda alteração de controller ou DTO deve ser
acompanhada destes comandos:

```bash
cd api
pnpm openapi:generate
cd ..
pnpm api:types:generate
pnpm --dir api openapi:check
pnpm api:types:check
pnpm typecheck
```

Sucessos JSON v1 têm `{ data, meta }`; erros têm `{ error, meta }`. Não envolva
respostas não JSON, como `/api/v1/orders/export/csv`. Mudanças incompatíveis de
path, método, request ou resposta exigem uma nova versão da API, não uma
alteração silenciosa do documento v1.

---

## 4. Criptografia de credenciais e revogação de sessões

Antes do primeiro deploy deste recurso, gere e grave no `.env` do servidor:

```bash
openssl rand -base64 32
# SETTINGS_ENCRYPTION_KEY=<resultado>
```

Essa chave não pode ser derivada do `AUTH_SECRET`, commitada nem perdida. Sem
ela a API de produção não sobe; sem a chave usada pelo ciphertext, um backup do
Mongo não contém informação suficiente para recuperar o token do gateway.

Plaintexts antigos são migrados na leitura, mas a migração completa deve ser
executada explicitamente antes de considerar a implantação concluída:

```bash
docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  exec -T api node dist/database/rotate-settings-secrets.js
```

Rotação sem downtime:

1. Mova a chave vigente para `SETTINGS_ENCRYPTION_PREVIOUS_KEYS`.
2. Gere uma nova `SETTINGS_ENCRYPTION_KEY` e recrie a API.
3. Execute `rotate-settings-secrets.js`; falha aborta sem apagar valores.
4. Confirme no Mongo que não resta valor fora de `enc:v1:` e só então remova a
   chave anterior e recrie a API novamente.

```javascript
db.settings.countDocuments({
  mercadoPagoAccessToken: {
    $nin: ["", null],
    $not: /^enc:v1:/
  }
})
// deve retornar 0
```

O envelope usa AES-256-GCM e é vinculado ao tenant. Isso protege dumps, snapshots
e acesso isolado ao banco; não protege contra comprometimento simultâneo do
host e das variáveis de ambiente.

Sessões administrativas são comparadas ao `sessionVersion` do usuário em toda
request da API. Trocar/resetar senha, mudar papel, remover usuário ou sair do
painel revoga JWTs anteriores. Para revogar todas as sessões sem trocar senha:
`POST /api/auth/admin/revoke-sessions` com o próprio Bearer token.

---

## 5. Hospedagem, HTTPS e domínios

A produção roda numa VPS KVM da Hostinger (`deploy@2.24.31.169`, pasta
`/home/deploy/flora-lis`), **compartilhada com o Economize no Caos**. Quem
fala com a internet é o **Caddy do Economize**, único dono das portas 80/443:

```
internet → Caddy (economize-caddy-1, TLS) ─┬─ economizze.tech → Economize
                                            └─ todo o resto → flora-lis-nginx → web / api
```

- A stack do Floruna não publica portas. O nginx entra na rede docker `edge`
  (subnet fixa `172.30.0.0/24`) com o apelido `flora-lis-nginx`.
- `deploy/edge/floruna.caddy` e `deploy/edge/floruna.global` vivem neste
  repositório e são **copiados à mão** para `/home/deploy/caddy-sites/`, que o
  Caddy do Economize importa (`EDGE_SITES_DIR` no `.env` dele). O deploy do
  Floruna não toca no Caddy.
- **TLS sob demanda:** o certificado de `floruna.com.br`, de cada
  `{slug}.floruna.com.br` e de cada domínio próprio sai no primeiro acesso. Antes
  de emitir, o Caddy pergunta `GET /_edge/tls-allowed?domain=…` ao nginx, que
  repassa para `GET /api/v1/tenants/tls-allowed`: 200 só para a raiz da
  plataforma e hosts que resolvem para uma loja. Não existe certbot, cron de
  certificado nem wildcard por DNS.
- **DNS no Cloudflare** (zona de `floruna.com.br`; no registro.br só ficam os
  servidores de nome do Cloudflare). Registros: `A floruna.com.br` e
  `A *.floruna.com.br` → IP da VPS. O wildcard é o que faz loja nova abrir sem
  criar DNS à mão. Todos em **"somente DNS"** (nuvem cinza): com o proxy ligado o
  Cloudflare termina o TLS e o Caddy não consegue emitir/renovar o certificado,
  além de o IP do cliente chegar mascarado à API. Registro explícito (ex.:
  `verdeflora-buques`) ganha do wildcard. DNSSEC desligado: se for ligar, cadastre
  no registro.br o DS que o Cloudflare mostrar (um DS velho derruba o domínio).

### Setup do host (uma vez)

```bash
docker network create --subnet 172.30.0.0/24 edge
mkdir -p /home/deploy/flora-lis /home/deploy/caddy-sites
cp deploy/edge/floruna.caddy deploy/edge/floruna.global /home/deploy/caddy-sites/
# no .env do Economize: EDGE_SITES_DIR=/home/deploy/caddy-sites
cd /home/deploy/economize && docker compose -f docker-compose.prod.yml up -d caddy
```

### Mudou algo em `deploy/edge/`

```bash
scp deploy/edge/floruna.* deploy@2.24.31.169:caddy-sites/
ssh deploy@2.24.31.169 'cd economize && docker compose -f docker-compose.prod.yml \
  exec caddy caddy reload --config /etc/caddy/Caddyfile'
```

O `reload` valida antes de aplicar: config inválida é recusada e a anterior
continua no ar.

### Domínio próprio de uma loja

O lojista faz sozinho em **Configurações → Domínio próprio**: informa o
endereço, publica os registros de DNS e clica em verificar. Depois disso o
domínio passa a resolver para a loja, e o certificado sai no primeiro acesso.
Nenhum passo da plataforma.

**Diagnóstico:** loja abre com erro de certificado →

```bash
# Roda DENTRO da rede edge: o nginx do Floruna não tem porta no host.
docker run --rm --network edge curlimages/curl -s -o /dev/null -w '%{http_code}\n' \
  "http://flora-lis-nginx/_edge/tls-allowed?domain=loja.exemplo.com.br"   # 200?
docker logs economize-caddy-1 2>&1 | grep -i 'loja.exemplo.com.br' | tail
```

404 no `tls-allowed` = o host não resolve para loja (domínio não verificado ou
loja inexistente). 200 e ainda sem certificado = veja o log do Caddy (DNS ainda
não aponta para a VPS, ou rate limit do Let's Encrypt).

---

## 6. Virada da raiz para o site do SaaS

A raiz do domínio serve o **site de vendas do SaaS**, e toda loja atende num
subdomínio: `{DEFAULT_TENANT_SLUG}.{PLATFORM_DOMAIN}`. Todo caminho antigo da
loja que ocupava a raiz (`/produtos`, `/eventos`…) devolve 301 para lá. Vale
igual em desenvolvimento: `localhost:3000` é a plataforma,
`flora-lis.localhost:3000` é a vitrine.

`PLATFORM_ROOT_ENABLED` continua existindo, mas com o default INVERTIDO
(`true`). Ele é hoje a saída de emergência, não a virada.

> **O subdomínio precisa resolver para a VPS.** O certificado sai sozinho no
> primeiro acesso (seção 5), mas só se o DNS `*.floruna.com.br` existir.

### Antes de subir esta versão

```bash
getent ahostsv4 "flora-lis.$PLATFORM_DOMAIN"   # precisa devolver o IP da VPS
```

### Como verificar depois do deploy

```bash
curl -sI https://$PLATFORM_DOMAIN/            # 200, site do SaaS
curl -sI https://$PLATFORM_DOMAIN/produtos    # 301 para o subdomínio
curl -sI https://flora-lis.$PLATFORM_DOMAIN/  # 200, vitrine da loja
```

### Rollback

`PLATFORM_ROOT_ENABLED=false` no `.env` + restart do `web`. A raiz volta a
servir a loja padrão e o site de vendas volta para `/plataforma` — sem deploy
de código e sem migração de dados.

---

## Site fora do ar

O Caddy é a borda dos dois sistemas da VPS: se ele cair, cai tudo.

```bash
ssh deploy@2.24.31.169
docker ps --format '{{.Names}}\t{{.Status}}'              # economize-caddy-1 e flora-lis-*
docker logs --tail 50 economize-caddy-1
docker run --rm --network edge curlimages/curl -sI http://flora-lis-nginx/   # nginx do Floruna responde?
```

- Caddy fora: `cd economize && docker compose -f docker-compose.prod.yml up -d caddy`.
- Caddy recusa subir com erro de config: algum arquivo em `~/caddy-sites/` está
  inválido. Mova-o para fora da pasta e suba de novo.
- Caddy no ar mas `flora-lis-nginx` não resolve: o nginx saiu da rede `edge`.
  `cd flora-lis && docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags up -d nginx`.

---

## 7. Cobrança: inadimplência e teste gratuito

Rodam sozinhos, uma vez por dia às 9h (`BillingDunningService`):

| Situação | O que acontece |
|---|---|
| Cobrança falha | Loja entra em graça de **7 dias**, mantém tudo do Profissional |
| Dias 0, 3 e 6 | E-mail de aviso para os donos (`master`) da loja |
| Dia 7 | Rebaixamento para Grátis + e-mail avisando |
| Pagamento volta a passar | Inadimplência é encerrada, nada é perdido |
| Teste gratuito (14 dias) | Avisos faltando 3 e 1 dia |

O rebaixamento **nunca** acontece por efeito colateral de webhook — fica só no
cron, para que a data de corte seja auditável.

Para conceder ou estender manualmente, use o painel de plataforma
(`/admin/plataforma`): trocar o plano ali limpa a inadimplência.

---

## 8. Auditoria

`/admin/auditoria` (só o dono da loja). Registra alterações de chave Pix,
gateway de pagamento, status de pedido, equipe, plano e domínio. Guarda **que**
campo mudou, nunca o valor — o log não pode virar um segundo lugar de onde
vazar credencial. Retenção de 1 ano por índice TTL.

---

## 9. Checagens de pré-voo do deploy

Dois scripts rodam no CI (job `web`) antes de qualquer merge. Ambos nasceram de
falhas reais: o script de deploy só executa no servidor, então erro ali aparece
com o deploy já em andamento.

| Script | Pega |
|---|---|
| `scripts/check-workflow-shell.py` | Erro de sintaxe no shell dos workflows (`bash -n`), incluindo o `script:` do ssh-action |
| `scripts/check-compose-images.py` | Tag de imagem que não existe no registry |

Rodar à mão:

```bash
python3 scripts/check-workflow-shell.py
python3 scripts/check-compose-images.py
```

O de imagens ignora o que o próprio pipeline constrói (`build:` ou `${VAR}`) e
só reprova quando o registry diz que a tag não existe — falha de rede vira
aviso, para o check não ser abandonado por instabilidade alheia.

---

## 10. Erros em produção

Sentry recebe todo erro 5xx com a tag `tenant` (slug da loja) e `tenant_plan`.
Filtre por `tenant:nome-da-loja` para separar bug geral de configuração de uma
loja específica. Requests de plataforma (signup, superadmin) vêm com
`tenant:none`.

---

## 11. Webhooks e reconciliação de pagamentos

### Inicialização da cobrança e contingência

Com Mercado Pago selecionado, a API não troca silenciosamente de provedor:
falha no gateway mantém o pedido reservado, marca
`paymentInitializationStatus: "failed"` e devolve uma orientação segura para
repetir o checkout com a mesma chave idempotente. O retry exponencial começa em
30 segundos, chega no máximo a uma hora e um worker por tenant roda a cada
minuto. O lease de 60 segundos permite que outra instância retome uma operação
interrompida.

A contingência para Pix direto é desabilitada por padrão. Ela só pode ser
habilitada em **Configurações → Pagamento** quando existe chave Pix. Quando
acionada, o pedido registra `paymentRail: "pix_offline"`,
`paymentFallbackUsed: true` e o motivo sanitizado; comprador e painel recebem
um aviso de que a confirmação será manual. Falha, recuperação e contingência
também aparecem na auditoria e em `criticalFlows.paymentInitialization` nas
métricas operacionais.

```javascript
// Inicializações falhas, em retry ou com lease abandonado.
db.orders.find(
  {
    tenantId: ObjectId("TENANT_ID"),
    paymentInitializationStatus: { $in: ["failed", "processing"] }
  },
  {
    paymentRail: 1,
    paymentInitializationStatus: 1,
    paymentInitializationAttempts: 1,
    paymentInitializationNextAttemptAt: 1,
    paymentInitializationLeaseUntil: 1,
    paymentInitializationLastError: 1,
    paymentFallbackUsed: 1
  }
).sort({ paymentInitializationNextAttemptAt: 1 }).limit(50)
```

Não altere a saga para `ready` manualmente. Corrija a credencial/conectividade e
aguarde o worker ou repita o checkout original; a chave idempotente preserva o
pedido e a operação no gateway.

Toda notificação do Mercado Pago é gravada em `paymentwebhookevents` antes da
consulta ao gateway. Um worker tenta processá-la imediatamente; em falha, usa
backoff exponencial (30 segundos até 1 hora). A cada minuto outro ciclo retoma
falhas e leases abandonados. A cada dez minutos, pedidos ainda pendentes há
mais de dois minutos são consultados no gateway mesmo sem webhook.

O endpoint não confia em status, valor ou referência enviados no POST: relê
esses dados com o token da loja. Divergências financeiras ficam no pedido em
`paymentReconciliationIssue` e aparecem no painel.

### Diagnóstico no Mongo

Use o `_id` real da loja; nunca faça atualização sem `tenantId`.

```javascript
// Falhas mais antigas da loja.
db.paymentwebhookevents.find(
  { tenantId: ObjectId("TENANT_ID"), state: "failed" },
  { providerPaymentId: 1, attempts: 1, lastError: 1, nextAttemptAt: 1 }
).sort({ nextAttemptAt: 1 }).limit(50)

// Pedidos que exigem decisão humana.
db.orders.find(
  {
    tenantId: ObjectId("TENANT_ID"),
    paymentReconciliationIssue: { $ne: null }
  },
  {
    status: 1,
    paymentStatus: 1,
    gatewayPaymentId: 1,
    paymentReconciliationIssue: 1
  }
)
```

Para antecipar o retry de **um evento failed já investigado**, altere apenas
`nextAttemptAt`; o worker mantém o lock e a idempotência:

```javascript
db.paymentwebhookevents.updateOne(
  {
    tenantId: ObjectId("TENANT_ID"),
    providerPaymentId: "PAYMENT_ID",
    state: "failed"
  },
  { $set: { nextAttemptAt: new Date() } }
)
```

### Cancelamento de pedido pago

Quando `paymentStatus` é `approved`, o painel solicita um reembolso **integral**
antes de mudar o pedido para `cancelado`. O estoque só é devolvido depois que o
Mercado Pago responde com reembolso aprovado e valor igual ao total do pedido.

O header `X-Idempotency-Key` é sempre `refund-{ORDER_ID}`. Portanto, timeout ou
queda depois do envio podem ser repetidos sem criar um segundo reembolso. O
worker roda a cada minuto e retoma:

- reembolso `processing` cujo lease venceu;
- reembolso `failed` quando chega `refundNextAttemptAt`;
- reembolso já confirmado cujo cancelamento local foi interrompido;
- pagamento aprovado depois de o pedido já ter sido cancelado.

Em falha, o pedido não é cancelado e o estoque não muda. O painel mostra o
motivo sanitizado e também permite tentar novamente escolhendo `Cancelado`.

```javascript
// Fila/exceções financeiras da loja.
db.orders.find(
  {
    tenantId: ObjectId("TENANT_ID"),
    refundStatus: { $in: ["processing", "failed"] }
  },
  {
    status: 1,
    paymentStatus: 1,
    gatewayPaymentId: 1,
    refundStatus: 1,
    refundAttempts: 1,
    refundLastError: 1,
    refundNextAttemptAt: 1
  }
)
```

Não altere `refundStatus` manualmente para `refunded`. Confirme a operação no
Mercado Pago e deixe o retry idempotente registrar o resultado. Reembolso
parcial continua fora do fluxo automático e exige tratamento operacional.

---

## 12. Outbox de pedidos

Checkout e mudança de status escrevem um registro em `outboxevents` dentro da
mesma transação do pedido. O worker roda a cada dez segundos, tenant por tenant,
e executa etapas independentes:

| Evento | Etapas |
|---|---|
| `order.created` | ledger/FEFO → notificação → e-mail |
| `order.status_changed` | notificação → e-mail |

Cada etapa confirmada entra em `completedSteps`. Se o SMTP falhar depois do
ledger, o retry começa no e-mail; não cria outro movimento de venda. O lease é
de cinco minutos e o backoff cresce de 30 segundos até uma hora. Eventos
processados expiram depois de 30 dias.

```javascript
// Falhas e eventos presos da loja.
db.outboxevents.find(
  {
    tenantId: ObjectId("TENANT_ID"),
    state: { $in: ["failed", "processing"] }
  },
  {
    type: 1,
    aggregateId: 1,
    attempts: 1,
    completedSteps: 1,
    lastError: 1,
    nextAttemptAt: 1,
    leaseUntil: 1
  }
).sort({ nextAttemptAt: 1 })
```

Para antecipar um retry já investigado, altere somente `nextAttemptAt` quando
o estado for `failed`:

```javascript
db.outboxevents.updateOne(
  {
    tenantId: ObjectId("TENANT_ID"),
    _id: ObjectId("OUTBOX_EVENT_ID"),
    state: "failed"
  },
  { $set: { nextAttemptAt: new Date() } }
)
```

Não marque etapas ou o evento como processados manualmente. O ledger é
transacional e possui `sourceKey` única. Notificações externas têm semântica
**pelo menos uma vez**: se o provedor receber a mensagem e a aplicação cair
antes de marcar a etapa, uma duplicata ainda é possível — limitação inerente a
SMTP/canais sem chave idempotente.

---

## 13. Paginação e exportação de pedidos

As coleções de maior volume usam página 1 e 20 itens por padrão. O limite
máximo aceito é 100; valores maiores retornam HTTP 400. Esse teto vale para
pedidos (admin e cliente), produtos, cupons, eventos, inscrições e avaliações.

```bash
# Página administrativa normal.
curl -H "Authorization: Bearer $TOKEN" \
  "https://api.exemplo.com/api/orders?page=1&limit=20"

# Deve retornar 400.
curl -H "Authorization: Bearer $TOKEN" \
  "https://api.exemplo.com/api/orders?limit=101"
```

`GET /api/orders/export/csv` mantém uma conexão HTTP aberta e percorre o MongoDB
por cursor. Somente os campos do arquivo são projetados e cada linha é enviada
assim que fica pronta; o histórico inteiro não é materializado no heap. O CSV
tem BOM UTF-8 e neutraliza valores iniciados por `=`, `+`, `-`, `@`, tab ou
carriage return para evitar execução como fórmula em planilhas.

```bash
curl --fail --location \
  -H "Authorization: Bearer $TOKEN" \
  "https://api.exemplo.com/api/orders/export/csv" \
  --output pedidos.csv
```

O streaming limita memória, mas ainda ocupa uma conexão e um cursor durante a
transferência. Para históricos cujo download exceda o timeout do proxy,
evolua o fluxo para job assíncrono com arquivo temporário em object storage;
não aumente indefinidamente o timeout do processo web.

---

## 14. Paginação da plataforma e domínios

`GET /api/tenants` é exclusivo do superadmin e retorna 20 lojas por padrão,
com máximo de 100. `summary` contém os totais globais de lojas, lojas no plano
Profissional e pedidos; `stats` contém produtos, pedidos e admins somente de
cada tenant da página.

```bash
curl --fail \
  -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
  "https://api.exemplo.com/api/tenants?page=1&limit=20"
```

A resposta da tabela usa projeção explícita e não inclui
`customDomainToken`, `mpPreapprovalId` ou outros campos operacionais que o
painel não utiliza.

`GET /api/tenants/custom-domains` segue o mesmo teto: quem consumir a rota
precisa paginar até `pages`.

---

## 15. Uploads de imagens

O endpoint administrativo aceita no máximo 5 MB, mas não confia no nome nem no
`Content-Type`. Sharp identifica e decodifica somente JPEG, PNG, WebP, AVIF e
GIF; rejeita dimensões acima de 8.000 px, mais de 40 milhões de pixels totais
ou animações acima de 60 frames. A saída é um WebP novo, com no máximo 2.560 px
por eixo e sem metadados do arquivo original.

Cada objeto novo usa `uploads/<TENANT_ID>/<UUID>.webp`. A aplicação soma os
objetos desse prefixo antes da escrita e aplica `UPLOAD_QUOTA_BYTES` (250 MB por
padrão). Em produção, o boot falha fechado sem:

```dotenv
S3_BUCKET=flora-lis-uploads
S3_REGION=us-east-1
S3_BASE_URL=https://cdn.exemplo.com/
UPLOAD_QUOTA_BYTES=262144000
```

`S3_BASE_URL` deve ser HTTPS. As credenciais podem vir de IAM role; não é
obrigatório definir chaves estáticas. O upload grava com criptografia SSE-S3,
cache imutável e sem ACL pública por objeto. A URL armazenada continua
same-origin; `/uploads/<tenant>/<arquivo>` valida o path e redireciona ao CDN.

O volume `uploads-data` de produção é deliberadamente somente leitura para não
quebrar URLs planas antigas. Antes de removê-lo, copie os objetos legados ao
bucket, associe cada um ao tenant correto, atualize as URLs persistidas para o
layout novo e confira catálogo, eventos, logo e banners. Não coloque todos os
legados sob um único tenant sem validar a propriedade.

Sinais operacionais:

- HTTP 415: bytes não representam um formato permitido;
- HTTP 413: bytes, dimensão, pixels ou frames excederam o limite;
- HTTP 507: a quota da loja foi atingida;
- falha no boot: S3/CDN obrigatório ausente ou URL do CDN inválida.

Para confirmar a política do bucket, verifique acesso pelo CDN, bloqueio de
escrita anônima, criptografia padrão, versionamento/lifecycle e alarmes de custo.
Malware scanning assíncrono continua recomendado para qualquer futura ingestão
de formatos que não sejam totalmente decodificados e reencodados.

---

## 16. CSP e headers de segurança

`CSP_MODE` aceita `off`, `report-only` e `enforce`. Produção assume
`report-only` quando a variável não é definida. Cada documento recebe um nonce
criptográfico novo; o Next o aplica aos scripts/styles internos e o JSON-LD de
produto o lê de `x-nonce`. Por isso o layout é dinâmico: não reverta para HTML
estático enquanto a política usar nonce.

As violações chegam em `POST /api/security/csp-report` pelos formatos
`report-to` e `report-uri`. O endpoint limita corpo e volume por minuto e só
registra diretiva, path e origens; query strings, amostras de script e user
agent não entram no log. Procure por:

```text
"event":"csp_violation"
```

Rollout:

1. publique com `CSP_MODE=report-only`;
2. observe pelo menos um ciclo representativo de catálogo, checkout, painel,
   analytics consentido, Sentry e domínios próprios;
3. corrija somente origens legítimas na política — não adicione
   `unsafe-inline` a `script-src`;
4. valide ausência de violações novas;
5. altere para `CSP_MODE=enforce`, publique e acompanhe 4xx/5xx e conversão;
6. para rollback emergencial, volte a `report-only`; use `off` apenas para
   diagnóstico curto.

```bash
curl -sSI https://loja.exemplo.com/ | grep -Ei \
  'content-security|reporting-endpoints|permissions-policy|referrer-policy|x-frame'
```

O nginx normaliza os headers básicos (incluindo HSTS) para todos os hosts,
enquanto a CSP permanece no Next porque o nonce muda por request. O deploy
confere `nginx -t` depois de trocar a config.

---

## 17. Regressão de navegador e acessibilidade

A suíte de browser não usa o Mongo nem as portas do Compose. Ela cria um
replica set descartável, compila/inicia a API em `4100`, semeia os dados e sobe
o Next em `3100` com Webpack/polling. O encerramento remove os processos e o
banco temporário.

```bash
# Uma vez por máquina:
pnpm install --frozen-lockfile
pnpm --dir api install --frozen-lockfile
pnpm exec playwright install chromium

# Fluxos críticos + axe WCAG A/AA:
pnpm test:e2e:web
```

Para depuração interativa, mantenha a pilha em um terminal e reutilize-a no
outro. `E2E_REUSE_SERVER=1` deve ser usado apenas quando essa pilha isolada já
estiver pronta:

```bash
# Terminal 1
pnpm test:e2e:stack

# Terminal 2
E2E_REUSE_SERVER=1 pnpm exec playwright test
E2E_REUSE_SERVER=1 pnpm test:e2e:web:ui
```

Falhas gravam `playwright-report/` e `test-results/` com trace, screenshot e
vídeo. No GitHub Actions esses diretórios são publicados como
`playwright-diagnostics`. O gate cobre:

- home, aviso de cookies, catálogo e login com axe;
- checkout móvel com axe;
- catálogo → carrinho → retirada → pedido confirmado;
- rota administrativa protegida → login → dashboard com axe.

---

## 18. Rate limiting, proxies e lockout de autenticação

Os contadores do `@nestjs/throttler` ficam em `throttle_buckets` no MongoDB,
com chave já hasheada, incremento atômico e índice TTL. Isso mantém o mesmo
limite quando há mais de uma réplica da API. `auth_attempts` guarda somente
HMACs de tenant+conta e tenant+conta+IP; não contém e-mail nem IP reversível.

A API deve continuar sem porta pública. `TRUST_PROXY` aceita uma lista
explícita de aliases/CIDRs do Express:

```dotenv
TRUST_PROXY=loopback,linklocal,uniquelocal
```

Nunca use `true`, `all` ou `*`: o boot os rejeita. No Compose, `uniquelocal`
cobre o container do BFF. O Nginx público sobrescreve `X-Forwarded-For` com
`$remote_addr`, e o Next o repassa à API. Se um CDN for colocado antes do
Nginx, configure `real_ip_header` e `set_real_ip_from` apenas com os CIDRs
oficiais do provedor; depois acrescente ao `TRUST_PROXY` somente os hops que
realmente alcançam a API. Teste sempre com um header XFF forjado.

Política de senha:

- tenant+conta+IP: bloqueia na 5ª falha; reincidência sobe para 5, 15 e 60 min;
- tenant+conta: começa na 10ª falha e limita credential stuffing distribuído;
- uma autenticação válida ou reset de senha limpa todos os buckets da conta;
- buckets sem atividade expiram automaticamente após aproximadamente 26 h;
- durante o bloqueio a API responde 429 com `Retry-After`.

O snapshot `GET /api/operations/metrics` expõe
`criticalFlows.authentication.adaptiveLockouts`. Crie alerta sobre aumento
abrupto deste contador e sobre a taxa de 429 em `/api/auth/*`; correlacione pelo
tenant e request ID, nunca adicionando e-mail/IP aos logs. O contador da métrica
ainda é local ao processo, enquanto o bloqueio em si é distribuído.

Validação após deploy:

```bash
# Deve responder 401 nas cinco primeiras falhas e 429 na tentativa seguinte.
for attempt in 1 2 3 4 5 6; do
  curl -si https://loja.exemplo.com/api/auth/admin/login \
    -H 'content-type: application/json' \
    --data '{"email":"lockout-check@example.com","password":"senha-errada"}' |
    grep -Ei 'HTTP/|retry-after'
done
```

Use uma conta sintética exclusiva e aguarde o TTL; não execute o teste contra
um usuário real. Em escala onde as escritas de proteção concorram com o
workload transacional, migre a mesma interface de storage para Redis gerenciado
com HA e TTL, preservando as chaves e os testes de concorrência.

---

## 19. Sentry no Next e source maps

O web inicializa o SDK pelos entrypoints do Next 16:

- `instrumentation.ts`: Node/Edge e erros de request/RSC/Actions/Proxy;
- `instrumentation-client.ts`: browser e transições do App Router;
- `app/global-error.tsx`: exceções de renderização que alcançam a raiz.

Configuração de runtime no `.env` do servidor:

```dotenv
SENTRY_DSN=https://...@....ingest.sentry.io/...
NEXT_PUBLIC_SENTRY_DSN=https://...@....ingest.sentry.io/...
SENTRY_ENVIRONMENT=production
```

O DSN público precisa também existir como repository secret
`NEXT_PUBLIC_SENTRY_DSN` no GitHub usado pelo build Docker; uma
variável `NEXT_PUBLIC_*` definida apenas no `docker compose` não altera o
JavaScript já compilado.

Para stack traces simbolizados, configure nas repository variables/secrets do
GitHub:

- variable `SENTRY_ORG`: slug da organização;
- variable `SENTRY_PROJECT`: slug do projeto web;
- secret `SENTRY_AUTH_TOKEN`: token restrito à criação de release/upload.

O token é montado como secret do BuildKit somente no comando `pnpm build`.
Nunca o adicione ao `.env` de runtime nem a `build-args`. Se o trio estiver
incompleto, o build continua com upload desabilitado; se estiver completo e o
upload falhar, o build falha fechado.

Cada imagem usa `github.sha` como release no browser e no servidor. Eventos
removem query string, fragmento, body, cookies, autorização e CSRF antes do
envio. Não ative `sendDefaultPii`; Session Replay mantém texto mascarado e mídia
bloqueada.

Aceite em staging:

1. publique uma imagem com DSNs e source maps configurados;
2. provoque uma exceção sintética numa rota/conta de teste, sem dados reais;
3. confirme evento browser e server na mesma release/SHA;
4. confirme stack trace simbolizado e environment correto;
5. confira que URL não tem query e que cookies/body/Authorization não existem;
6. remova o gatilho sintético antes de promover a imagem.

---

## 20. Gates de supply chain, scans e attestations

Nenhum workflow pode usar tag móvel de Action. Cada `uses:` remoto aponta para
um SHA de 40 caracteres e mantém a versão humana em comentário. Valide antes
de alterar o CI:

```bash
python3 scripts/check-actions-pinned.py
python3 scripts/check-workflow-shell.py
python3 scripts/check-compose-images.py
```

Confirme o SHA novo com `git ls-remote` no repositório oficial e revise as
notas da release; não copie hashes de snippets de terceiros. O verificador
falha o próprio CI se alguém voltar a `@v4`, `@main` ou equivalente.

O job `security` roda Trivy sobre o checkout antes das imagens e bloqueia
vulnerabilidades, segredos ou misconfigurações HIGH/CRITICAL. Depois:

1. cada build publica somente a tag imutável `${GITHUB_SHA}`;
2. BuildKit anexa SBOM e provenance em modo máximo;
3. Trivy analisa a imagem pelo digest, incluindo pacotes do sistema;
4. somente com scan verde o digest é promovido para `latest`;
5. o deploy usa a tag `${GITHUB_SHA}`, nunca `latest`.

Assim, uma imagem reprovada pode existir temporariamente no registry pelo SHA,
mas não substitui `latest` e não chega ao job de deploy. Aplique lifecycle no
GHCR para remover tags SHA antigas/reprovadas sem apagar as revisões mantidas
para rollback.

Investigue qualquer gate vermelho antes de usar ignore. Um falso positivo deve
ter exceção mínima, vinculada a issue, dono, justificativa e data de expiração;
não reduza globalmente severidade nem desative o scanner.

**Toolchain de instalação removida das imagens de runtime (proposital).** O
`node:22-alpine` traz npm e corepack; o npm vendoriza sigstore/tar/picomatch/
brace-expansion/undici e o bundle de pnpm que o corepack cacheia em
`~/.cache/node/corepack` vendoriza tar/undici. Todos acumulam CVEs
HIGH/CRITICAL que o Trivy aponta na imagem, embora **nada em runtime os
utilize**: o web roda `node` puro sobre o output standalone e a API roda
`node dist/main.js` — o pnpm/corepack só instalam as deps de produção durante
o BUILD da imagem.

Por isso os estágios `runner` removem, após o `pnpm install`, todo o resto:

- web: `/usr/local/lib/node_modules/npm` + binários npm/npx (nunca usa corepack);
- API: npm, corepack, os shims (pnpm/yarn) e o cache `/root/.cache/node/corepack`.

Não restaure npm/corepack nos runners para "consertar" um build — é o oposto.
Se precisar da toolchain num passo de runtime futuro, instale-a nesse passo e
remova em seguida, no mesmo layer; não a deixe residente na imagem final.
Verifique localmente com o mesmo scanner do CI:

```bash
docker build -t flora-api-scan:local api
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  ghcr.io/aquasecurity/trivy:0.70.0 image --scanners vuln \
  --severity HIGH,CRITICAL --exit-code 1 flora-api-scan:local
```

---

## 21. Migrações versionadas de schema

O deploy roda `node dist/database/migrate.js` com a imagem NOVA da API antes de
trocar os containers (ver job `deploy` no `ci.yml`). O runner:

- guarda o histórico em `schema_migrations` (id, descrição, data, duração);
- usa lock global em `schema_migration_lock` — dois deploys simultâneos não
  migram ao mesmo tempo; um lock com mais de 1h é considerado abandonado e é
  tomado;
- aplica as pendentes na ordem do registry e para na primeira falha, deixando
  as anteriores registradas e os containers atuais no ar.

```bash
# Manualmente no servidor (mesma imagem que está rodando)
docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags \
  run --rm --no-deps api node dist/database/migrate.js

# Só listar o estado, sem aplicar nada
docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags \
  run --rm --no-deps api node dist/database/migrate.js --status

# Em desenvolvimento
cd api && pnpm migrate:status && pnpm migrate
```

Para criar uma migração: novo arquivo em `api/src/database/migrations/` com o
próximo prefixo (`0002-...`), registrado no fim de
`api/src/database/migrations/registry.ts`. Regras no comentário de
`migrations/types.ts`: id imutável, `up` idempotente sempre que possível, sem
`down` (reverter = backup + nova migração corretiva). Nunca remova nem
reordene entradas já aplicadas — o runner recusa o registry inconsistente.

Faça backup antes de qualquer migração que altere dados (não apenas índices).

---

## 22. LGPD: exportação, exclusão de titular e cascata de tenant

Rotas (mesmo contrato em `/api/v1/*`):

- `GET /api/v1/privacy/me/export` (cliente logado) — devolve conta, pedidos
  (da conta e de convidado com o mesmo e-mail) e inscrições em eventos.
- `POST /api/v1/privacy/me/erase` (cliente logado, corpo `{ "password" }`) —
  anonimiza os pedidos, apaga inscrições e a conta.
- `POST /api/v1/privacy/subjects/export` e `POST /api/v1/privacy/subjects/erase`
  (papel `master`, corpo `{ "email" e/ou "phone" }`) — atendem titulares SEM
  conta (checkout convidado) que pedem pelos canais da loja.

Entradas na interface (chamam as rotas acima via Server Action, com o Bearer
da sessão):

- Cliente logado: seção "Privacidade e dados" em `/conta` — exportar baixa um
  JSON; excluir confirma a senha e encerra a sessão.
- Proprietário (master/superadmin): página `/admin/privacidade` para titulares
  sem conta, por e-mail/telefone, com modal de confirmação na exclusão. O link
  do painel só aparece para esse papel.

Comportamento da exclusão:

- Pedidos NÃO são apagados: nome, telefone, e-mail, endereço e cartão de
  mensagem são removidos (`privacyErasedAt` marca o pedido); itens, valores e
  trilha de pagamento permanecem por obrigação fiscal/contábil.
- Pedido com fulfillment em aberto (fora de `entregue`/`cancelado`) bloqueia a
  exclusão com 409 — conclua ou cancele antes.
- Avaliações guardam apenas o nome exibido (sem e-mail/telefone), então não
  são associáveis com segurança a um titular; remova via moderação quando o
  pedido do titular identificar a avaliação.
- Toda exportação/exclusão entra na trilha de auditoria (`lgpd.export`,
  `lgpd.erase`) sem duplicar PII no log.

Cascata de exclusão de loja (encerramento de contrato):

```text
1. Suspenda a loja em /admin/plataforma (status: suspended).
2. Expanda a loja → "Excluir definitivamente" → digite o slug para confirmar.
```

O botão só aparece para loja suspensa. A UI da plataforma chama a rota BFF
`DELETE /api/admin/platform/tenants/{id}?confirm={slug}`, que orquestra as
duas camadas: primeiro a cascata no banco pela API
(`DELETE /api/v1/tenants/{id}`), depois a remoção dos uploads no storage.

A cascata percorre TODOS os models com `tenantId` (qualquer schema novo com
`tenantScoped()` entra sozinho), remove resets/OTPs dos admins da loja e apaga
o documento do tenant por último — se falhar no meio, a loja continua
suspensa/resolvível e a operação pode ser repetida. A resposta lista contagens
por coleção; o resultado também sai no log estruturado (o audit log da loja é
apagado junto, por definição).

Os uploads da loja (prefixo `uploads/<id>/` no S3, ou o diretório
correspondente no volume) são removidos automaticamente APÓS o banco
confirmar. Se essa limpeza falhar, o banco já foi apagado e não é revertido: a
resposta traz `uploadsDeleted: false`, a UI avisa e o prefixo deve ser
removido manualmente do bucket.

---

## 23. Acesso de superadmin (gestão da plataforma)

Não há rota de login separada: o superadmin entra pelo mesmo `/admin/login`. O
que muda é o papel — ao logar com uma conta `superadmin`, o menu ganha a seção
**Plataforma → Lojas** (`/admin/plataforma`) e as ações de `master`
(ex.: `/admin/privacidade`).

A conta **não existe por padrão**. É criada/sincronizada no boot da API a partir
de duas variáveis de ambiente (ambas obrigatórias; sem elas, nada é criado):

```bash
# no .env de produção (/home/deploy/flora-lis/.env)
SUPERADMIN_EMAIL=voce@seudominio.com     # e-mail válido
SUPERADMIN_PASSWORD=umaSenhaBemForte     # mínimo 8 caracteres
```

O `TenantBootstrapService.ensureSuperadmin` faz **upsert** no tenant padrão com
`role: 'superadmin'` — a cada boot ele ressincroniza a senha com o `.env`. Isso
também é o jeito de resetar um superadmin esquecido: troque `SUPERADMIN_PASSWORD`
e recrie a API.

Para aplicar sem esperar o próximo deploy (a API precisa reiniciar para rodar o
boot):

```bash
cd /home/deploy/flora-lis
docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags \
  up -d --no-deps api
docker logs flora-lis-api-1 --tail 20 | grep -i superadmin   # "Superadmin criado: ..."
```

Se o `up` reclamar de `denied` no GHCR (sessão sem login no registry), rode
`docker login ghcr.io -u <usuário>` antes — a imagem da API já está local, é só
o check de manifest. Ou deixe para o próximo deploy, que recria a API e cria a
conta automaticamente.

**Host importa:** o superadmin vive no tenant padrão, então logue no host da
loja padrão (o domínio/plataforma), não no subdomínio de outra loja.

---

## 24. Lojas de demonstração (showcase de templates)

`api/src/database/seed-showcase.ts` cria **cinco lojas propositalmente
diferentes** — uma por template. Serve para demonstrar (a você, a um cliente ou
num print) que o SaaS não entrega cinco vezes a mesma vitrine.

| Loja | Slug | Cara |
| --- | --- | --- |
| Carta de Amor | `carta-de-amor` | Romântica: vinho + rosé, banner imersivo, grade de 2, cards com sombra |
| Flor de Feira | `flor-de-feira` | Feira: verde-folha + girassol, fonte urbana, banner split sangrado, grade de 4, cards editoriais |
| Casa dos Cactos | `casa-dos-cactos` | Solar: areia + terracota, banner lateral duplo, grade de 3, cards com moldura |
| Jardim da Despedida | `jardim-da-despedida` | Funeral: azul ardósia + marfim, banner moldura, sem CTA de eventos, densidade aérea |
| Miudezas Floridas | `miudezas-floridas` | Lembrancinhas: coral + azul-pó, banner invertido, densidade compacta |

O mesmo seed grava os cinco cards do carrossel **"Lojas na plataforma"** da
landing (coleção `showcaseitems`, upsert pelo nome da loja). As imagens são
prints dessas lojas em `public/images/showcase/vitrines/` — mudou o tema de uma
loja, tire o print de novo. As lojas do `showcase-v1` (Rosa & Espinho, Verde
Vivo, Atelier Floral, Flor do Campo, Orquidário Real) continuam no banco de
produção; o seed não as apaga.

O gate `SEED_SHOWCASE` precisa estar no `.env` **e** no `environment:` da API em
`docker-compose.prod.yml` — sem a segunda, o valor nunca chegava ao container.

```bash
# Local, contra o Mongo de desenvolvimento:
SEED_SHOWCASE=true pnpm --filter floruna-api seed:showcase
```

Depois, cada loja atende em `{slug}.{PLATFORM_DOMAIN}` (precisa do DNS
`*.{PLATFORM_DOMAIN}` — ver seção 5).

### Roda no deploy, UMA vez

O job `deploy` invoca `node dist/database/seed-showcase.js` logo após as
migrações — mas ele só escreve dados **na primeira vez**:

- **Gate `SEED_SHOWCASE`**: sem `SEED_SHOWCASE=true` no `.env`, o seed se
  autopula (log e sai 0). Habilite em produção para que as lojas de demonstração
  sejam criadas; deixe ausente onde não as quer.
- **Marcador de execução única**: ao concluir com sucesso, grava
  `{ _id: "showcase-v1" }` em `seed_markers`. Nas próximas execuções ele vê o
  marcador e pula. Para re-semear (mudou o conjunto de lojas), remova o
  documento **ou** faça bump do marcador no código para `showcase-v2`.
- O passo **não aborta o deploy** se falhar (dado de demonstração não é
  crítico) — emite `::warning::`.

### O que o seed faz e o que ele apaga

Para cada loja: faz **upsert** do tenant (nunca duplica), grava `settings`
(tema + ordem das seções) e **apaga e recria** produtos e campanhas **daquela
loja** — as queries são escopadas pelo plugin de tenant, então a loja principal
não é tocada. Com o marcador, isso só acontece na primeira execução.

Duas travas de segurança:

1. **Gate `SEED_SHOWCASE=true` + marcador** (acima): sem o flag não roda; com o
   marcador presente, pula. Substitui o bloqueio geral de seed de produção — é
   apropriado porque este seed só toca os 5 slugs do showcase, nunca dados
   reais.
2. Se algum slug do showcase coincidir com o `defaultTenantSlug`, o seed aborta
   antes de escrever — senão o catálogo real da loja principal seria varrido.

### Campanhas nascem agendadas (de propósito)

Cada loja recebe uma campanha **publicada, mas com a janela no futuro**. Uma
campanha ativa veste o hero e a faixa da home, o que esconderia justamente o
template que se quer demonstrar. Para ver uma campanha no ar, entre no painel da
loja e adiante a data de início.

### Trocar os placeholders por fotos reais

Os banners são ilustrações SVG on-brand em `public/templates/<slug>/hero.svg` —
nenhuma foto é baixada nem hotlinkada (licença, e o `remotePatterns` do
`next/image` bloquearia). Para colocar uma foto de verdade numa loja:

1. Coloque o arquivo em `public/templates/<slug>/hero.jpg` (vertical, ~1200×1500).
2. No painel **Aparência → Banner principal → Imagem do banner**, aponte para
   `/templates/<slug>/hero.jpg`; ou faça upload direto pelo campo, que grava em
   `/uploads/...`.

O mesmo vale para os cinco templates de fábrica (`public/templates/editorial`,
`romantico`, `botanico`, `moderno`, `vibrante`), usados pela galeria "Templates
prontos".

## 25. Gate de go-live (rascunho → publicada)

Uma loja tem um estado de **publicação** separado do `status` de plataforma
(`active`/`suspended`) e do `onboardingCompleted` (wizard de descoberta):

- **Campo**: `Tenant.goLiveAt` (`Date | null`). `null` = **rascunho**.
- **Virtual**: `isLive` = `status === 'active' && goLiveAt <= agora`.

**O que o cliente vê**: enquanto a loja é rascunho, a vitrine pública
(`app/(site)/layout.tsx`) renderiza `StoreComingSoon` ("em preparação") no lugar
da loja. O gate é **fail-open**: se o tenant não resolve (host desconhecido ou
API fora), NÃO bloqueia — não tira do ar uma loja publicada por erro transitório.
O painel do lojista funciona normalmente em rascunho, para ele configurar.

**Pré-voo (`GoLiveService`)**: o checklist é sempre **recomputado** dos dados
reais (nunca guardado). Itens obrigatórios: identidade (`onboardingCompleted`),
≥1 produto ativo, forma de recebimento (Pix **ou** gateway com token). WhatsApp
é recomendado, não bloqueante. `POST /tenants/me/go-live` só publica quando o
obrigatório está cumprido — a API recusa (`403`) caso contrário; o botão travado
no painel é só conveniência.

**Endpoints** (`/tenants/me/go-live`): `GET` devolve o checklist + estado;
`POST` publica (auditoria `tenant.published`); `DELETE` volta a rascunho
(`tenant.unpublished`). O route web (`app/api/admin/go-live`) revalida
`storeTag(host)` para a vitrine sair do "em preparação" na hora.

**Onde aparece**: card `GoLiveCard` no topo do dashboard. Publicada, vira uma
faixa "Loja no ar" discreta com opção de despublicar.

### Backfill e novas lojas

- **Migração `0002-backfill-golive`**: publica toda loja pré-existente com
  `goLiveAt = createdAt`, para o gate não tirar ninguém do ar no primeiro deploy.
  Idempotente (só toca documentos sem o campo).
- **Seeds**: a loja padrão (`seed.ts`) e as 5 de demonstração (`seed-showcase.ts`)
  nascem publicadas (`goLiveAt = agora`).
- **Cadastros reais** (signup) nascem em **rascunho** — precisam passar o pré-voo
  e publicar.

## 26. Devolução e substituição de pedidos

Ajustes pós-venda ficam em `OrderResolutionService` (`api/.../orders`), separados
da saga de reembolso do CANCELAMENTO (que é integral e assíncrona). Aqui é
operador-iniciado e **síncrono**: o erro sobe direto para quem clicou no painel.

- **Registro:** cada ação vira um item append-only em `order.resolutions`. Os
  `order.items` originais **nunca** são mutados (integridade fiscal da venda) — a
  resolução documenta o que mudou depois.
- **Reembolso parcial** (`POST /orders/:id/resolutions/refund`): exige pagamento
  aprovado; `refundedAmount` é incrementado de forma **atômica e condicional**
  (`reserveRefundAmount` — `$expr` garante `refundedAmount + novo ≤ total`), então
  dois operadores não ultrapassam o total. Rail Mercado Pago → chama
  `refundPaymentPartial` (amount no corpo); Pix manual/sem gateway → registrado
  como `manual` (a loja devolve o dinheiro; o sistema só concilia). Se o gateway
  recusa, a reserva é desfeita (`releaseRefundAmount`). Itens marcados como
  devolvidos podem voltar ao estoque (`restock`), best-effort.
- **Substituição** (`POST /orders/:id/resolutions/substitution`): baixa o
  substituto do estoque PRIMEIRO (aborta cedo se faltar); opcionalmente devolve o
  original ao estoque. Sem mexer no total (a loja absorve a diferença — realidade
  de floricultura).
- **Auditoria:** `order.refund_partial` e `order.substitution`.
- **Painel:** no detalhe do pedido (`OrderResolutions`) — histórico + formulários
  de devolução e substituição.

## 27. Métricas de conversão (funil da vitrine)

Ver `docs/METRICS_TAXONOMY.md` para a taxonomia. Em resumo:

- **Eventos** (`lib/analytics/funnel.ts` → `POST /api/metrics/track` → `POST
  /metrics/funnel/track`): `view_product` (página de produto), `add_to_cart`
  (botão de adicionar), `begin_checkout` (montagem de `/checkout`). `sendBeacon`
  best-effort, anônimo — como os Web Vitals, **não** depende de consentimento.
- **Armazenamento:** coleção `funneldaily`, agregada por **tenant+dia+evento**
  (`$inc`, upsert atômico). Nunca guarda evento individual (sem PII).
- **Dashboard:** `/admin/metricas` (`GET /metrics/funnel?days=7|30|90`) —
  funil visita→carrinho→checkout→pedido, conversão e GMV. O estágio "pedido" vem
  de `orders` (fonte de verdade), não de contador de evento.
