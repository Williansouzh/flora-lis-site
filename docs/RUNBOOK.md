# Runbook de operação

Procedimentos que precisam existir por escrito porque só são consultados sob
pressão. Leia o de backup **antes** de precisar dele.

---

## 1. Migração para replica set (fazer UMA vez)

O MongoDB passou a subir com `--replSet rs0`. Isso habilita transações
multi-documento (checkout atômico) e dá um oplog, sem o qual o `mongodump` não
tem snapshot consistente entre coleções.

Converter um volume standalone existente é seguro — o mongod sobe com os dados
atuais e só cria o oplog. Ainda assim:

```bash
# 1. Backup do estado atual, ANTES de qualquer coisa.
cd /caminho/do/projeto
MONGO_URL="mongodb://localhost:27017" ./scripts/backup-mongo.sh

# 2. Sobe a stack já com replica set.
docker compose -f docker-compose.prod.yml up -d mongo

# 3. Confirma que o replica set inicializou (PRIMARY).
docker compose -f docker-compose.prod.yml exec mongo \
  mongosh --quiet --eval 'rs.status().myState'   # deve imprimir 1

# 4. Sobe o resto.
docker compose -f docker-compose.prod.yml up -d
```

**Como saber se funcionou:** o log da API deixa de mostrar o aviso
`MongoDB sem replica set`. Em produção, checkout, cancelamento e outras
operações transacionais falham com HTTP 503 enquanto o replica set estiver
indisponível. Esse comportamento é intencional: uma indisponibilidade explícita
é recuperável; pedido, cupom e estoque parcialmente gravados não são.

---

## 2. Backup

Automático: o deploy sobe os serviços de backup num **segundo passo**, depois
da aplicação. Eles fazem `mongodump --oplog` a cada `BACKUP_INTERVAL_HOURS`
(default 6h) no volume `backups-data`, e o `backup-sync` copia para o S3 a cada
hora.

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
docker compose -f docker-compose.prod.yml logs --tail=50 backup
```

### Teste de restauração (trimestral)

Um backup nunca restaurado não é backup. O modo `--dry-run` não altera nada:

```bash
./scripts/restore-mongo.sh --dry-run flora-lis_20260721_030000.archive.gz
```

### Restauração real

**Destrutivo — atinge TODAS as lojas.** O script pede confirmação digitada,
salva um dump do estado atual em `/tmp` e para `api`/`web` durante a operação.

```bash
./scripts/restore-mongo.sh flora-lis_20260721_030000.archive.gz
```

Depois: conferir `/api/health/ready` dentro do container e abrir uma loja real
antes de liberar acesso.

---

## 3. Saúde, logs e métricas operacionais

Os probes têm objetivos diferentes:

- `GET /api/health/live`: o processo Node responde; não reinicie a API apenas
  porque o Mongo ficou temporariamente indisponível.
- `GET /api/health/ready`: faz um ping no Mongo e devolve HTTP 503 quando a API
  deve sair de rotação.
- `GET /api/health`: alias de compatibilidade do readiness.

Como a API não publica porta no host, diagnostique pela rede do Compose:

```bash
docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  exec -T api wget -qO- http://localhost:4000/api/health/ready
```

Logs da API são JSON em produção. O `requestId` da resposta pode ser buscado
diretamente:

```bash
docker compose -f docker-compose.prod.yml logs api |
  grep '"requestId":"ID-DA-RESPOSTA"'
```

`GET /api/operations/metrics` exige JWT de superadmin. Ele expõe volume em voo,
erros 4xx/5xx, duração por rota, memória e os fluxos de checkout/webhook. Os
contadores são locais ao processo e zeram em restart; não servem como histórico.

SLOs iniciais para validar por 30 dias antes de assumir compromisso comercial:

- disponibilidade da vitrine: 99,9%;
- disponibilidade do checkout (`POST /api/orders`, excluindo 4xx): 99,5%;
- readiness da API: 99,9%;
- nenhum webhook/reembolso em estado `failed` além do limite do backoff.

Alertas externos mínimos: consumo de 50% e 100% do error budget, readiness
indisponível por 2 minutos, taxa 5xx do checkout acima de 2% por 5 minutos,
inbox/outbox/reembolso sem progresso e ausência de backup externo. Sentry cobre
exceções, mas não substitui esses monitores nem o armazenamento temporal.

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

## 5. Domínio próprio de uma loja

O lojista faz sozinho em **Configurações → Domínio próprio**: informa o
endereço, publica os dois registros de DNS e clica em verificar. O domínio só
passa a rotear tráfego depois disso — é o que impede alguém de reivindicar
domínio de terceiros.

Falta um passo do lado da plataforma: **emitir o certificado**. Sem ele o
navegador bloqueia a loja com erro de certificado.

```bash
# Instale no cron do host (a cada 6h cobre domínios novos e renovação):
0 */6 * * * cd /caminho/do/projeto && SUPERADMIN_TOKEN=... ./scripts/sync-custom-domains.sh >> /var/log/flora-domains.log 2>&1
```

O script consulta os domínios verificados na API, emite um certificado
Let's Encrypt por domínio, escreve o `server` block em `nginx/custom-domains/`
e recarrega o nginx. É idempotente — rodar de novo não faz mal.

**Diagnóstico:** loja abre com erro de certificado → o cron ainda não rodou ou
a emissão falhou (domínio pode não estar apontando para o servidor). Rode o
script à mão e leia a saída.

---

## 6. Virada da raiz para o site do SaaS

Por padrão a raiz do domínio continua servindo a **loja** — exatamente como
antes. O site de vendas fica em `/plataforma`. Nada muda no deploy.

Ligar a virada troca o endereço público da loja que ocupa a raiz: ela passa a
atender em `{DEFAULT_TENANT_SLUG}.{PLATFORM_DOMAIN}`, e todo caminho antigo
(`/produtos`, `/eventos`…) devolve 301 para lá.

> **Sem DNS wildcard resolvendo e certificado emitido, a loja sai do ar.**
> A raiz deixa de servi-la e o subdomínio ainda não responde.

### Ordem correta

```bash
# 1. Wildcard no DNS: *.SEU_DOMINIO → IP do servidor. Confirme ANTES:
getent ahostsv4 "flora-lis.$PLATFORM_DOMAIN"   # precisa devolver o IP

# 2. Certificado que cubra o wildcard
DOMAIN=$PLATFORM_DOMAIN WILDCARD=1 bash nginx/init-letsencrypt.sh

# 3. Só então ligue a flag
echo 'PLATFORM_ROOT_ENABLED=true' >> .env
docker compose -f docker-compose.prod.yml up -d web
```

### Como verificar

```bash
curl -sI https://$PLATFORM_DOMAIN/            # 200, site do SaaS
curl -sI https://$PLATFORM_DOMAIN/produtos    # 301 para o subdomínio
curl -sI https://flora-lis.$PLATFORM_DOMAIN/  # 200, vitrine da loja
```

### Rollback

`PLATFORM_ROOT_ENABLED=false` no `.env` + restart do `web`. Volta ao estado
anterior sem deploy de código e sem migração de dados.

---

## Site fora do ar com ERR_CONNECTION_REFUSED em https

Sintoma: `http://` responde, `https://` recusa conexão. Quase sempre significa
que o `nginx/app.conf` do servidor virou a versão HTTP-only, que só escuta na
porta 80.

Recuperação imediata (o deploy grava um backup antes de sobrescrever):

```bash
cd /opt/flora-lis
cp nginx/app.conf.bak nginx/app.conf
docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags \
  up -d --force-recreate nginx
```

Depois confira por que caiu para HTTP:

```bash
grep -E '^(DOMAIN|CORS_ORIGIN)=' .env    # DOMAIN precisa bater com o cert
ls certbot/conf/live/                     # nome do diretório do certificado
```

O deploy só usa o template HTTPS quando existe `certbot/conf/live/$DOMAIN`. Se
`DOMAIN` estiver vazio ou diferente do nome do diretório, ele não encontra o
certificado. Desde a correção, esse caso **não rebaixa mais** um nginx que já
serve 443 — ele mantém a config vigente e falha o job com erro explícito.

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

`GET /api/tenants/custom-domains` segue o mesmo teto. O script
`scripts/sync-custom-domains.sh` consulta páginas de 100 itens até `pages` e só
depois compara a lista completa com os arquivos do Nginx. Não substitua esse
loop por uma única chamada: acima de 100 domínios isso removeria configurações
válidas como se fossem órfãs.

```bash
bash -n scripts/sync-custom-domains.sh
SUPERADMIN_TOKEN="..." PLATFORM_API="http://localhost:4000/api" \
  ./scripts/sync-custom-domains.sh
```

---

## 15. Regressão de navegador e acessibilidade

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
