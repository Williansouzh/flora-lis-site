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
`MongoDB sem replica set — o checkout roda SEM transação`. Enquanto esse aviso
aparecer, o sistema continua funcionando com a compensação manual antiga (nada
quebra), mas sem atomicidade real.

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

Depois: conferir `/api/health` e abrir uma loja real antes de liberar acesso.

---

## 3. Domínio próprio de uma loja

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

## 4. Virada da raiz para o site do SaaS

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

## 5. Cobrança: inadimplência e teste gratuito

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

## 6. Auditoria

`/admin/auditoria` (só o dono da loja). Registra alterações de chave Pix,
gateway de pagamento, status de pedido, equipe, plano e domínio. Guarda **que**
campo mudou, nunca o valor — o log não pode virar um segundo lugar de onde
vazar credencial. Retenção de 1 ano por índice TTL.

---

## 7. Checagens de pré-voo do deploy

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

## 8. Erros em produção

Sentry recebe todo erro 5xx com a tag `tenant` (slug da loja) e `tenant_plan`.
Filtre por `tenant:nome-da-loja` para separar bug geral de configuração de uma
loja específica. Requests de plataforma (signup, superadmin) vêm com
`tenant:none`.
