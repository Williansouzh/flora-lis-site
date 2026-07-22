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

Automático: o serviço `backup` sobe junto com a stack e faz `mongodump --oplog`
a cada `BACKUP_INTERVAL_HOURS` (default 6h) no volume `backups-data`. O serviço
`backup-sync` copia para o S3 a cada hora.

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

## 4. Cobrança: inadimplência e teste gratuito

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

## 5. Auditoria

`/admin/auditoria` (só o dono da loja). Registra alterações de chave Pix,
gateway de pagamento, status de pedido, equipe, plano e domínio. Guarda **que**
campo mudou, nunca o valor — o log não pode virar um segundo lugar de onde
vazar credencial. Retenção de 1 ano por índice TTL.

---

## 6. Erros em produção

Sentry recebe todo erro 5xx com a tag `tenant` (slug da loja) e `tenant_plan`.
Filtre por `tenant:nome-da-loja` para separar bug geral de configuração de uma
loja específica. Requests de plataforma (signup, superadmin) vêm com
`tenant:none`.
