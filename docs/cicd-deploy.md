# CI/CD — GitHub Actions + VPS (Hostinger)

Pipeline completo: testes → build de imagens → push no ghcr.io → deploy na VPS via SSH.

---

## Fluxo

```
push → main                        pull_request
         │                               │
    [api] + [web]                  [api] + [web]
    build + unit/e2e               build + unit/e2e
          \ /                           \ /
       [browser]                    [browser]
    Playwright + axe              Playwright + axe
         │
    [docker]  ← só na main
    push → ghcr.io/<repo>/api:<sha>
    push → ghcr.io/<repo>/web:<sha>
         │
    [deploy]
    scp compose + nginx + scripts → VPS:/home/deploy/flora-lis/
    ssh → migrações + docker compose pull + up -d + smoke
```

PRs só rodam CI (sem deploy). Merge na `main` dispara o pipeline completo.
O job `browser` usa MongoDB descartável, Chromium real e bloqueia a publicação
das duas imagens. Em falha, traces, vídeos, screenshots e relatório HTML ficam
disponíveis no artifact `playwright-diagnostics` por sete dias.

A VPS é compartilhada com o Economize no Caos, cujo Caddy é a borda HTTPS dos
dois sistemas. Arquitetura, TLS sob demanda e setup do host: RUNBOOK §5.

---

## 1. Secrets no GitHub

`Settings → Secrets and variables → Actions → New repository secret`

| Secret | Descrição |
|---|---|
| `VPS_HOST` | IP da VPS (`2.24.31.169`) |
| `VPS_USER` | `deploy` (está no grupo `docker`; root não entra por SSH) |
| `VPS_SSH_KEY` | Chave privada de uma chave **exclusiva do CI**, com a pública em `~deploy/.ssh/authorized_keys` |

> O `GITHUB_TOKEN` (para push e pull no ghcr.io) é gerado automaticamente pelo Actions — não precisa criar.

---

## 2. Setup da VPS (uma vez)

Rede `edge`, pasta do Caddy e pasta do projeto: RUNBOOK §5. Depois:

```bash
cd /home/deploy/flora-lis
nano .env        # copie o .env de produção e ajuste DOMAIN/CORS_ORIGIN/FRONTEND_URL/SMTP_FROM
chmod 600 .env
```

O banco é o MongoDB Atlas: libere o IP da VPS em **Network Access**. As imagens
ficam no S3: fora da AWS não há IAM role, então `AWS_ACCESS_KEY_ID` e
`AWS_SECRET_ACCESS_KEY` precisam estar no `.env` (servem também ao `backup-sync`).

---

## 3. Primeiro deploy

Com `.env` no lugar, o primeiro merge na `main` (ou um re-run do job `deploy`)
faz tudo: copia os arquivos, roda migrações, sobe a stack e confere o smoke.

---

## 4. Nginx

O `nginx` da stack não publica portas: o deploy copia `nginx/app.proxied.conf`
para `nginx/app.conf`, e o Caddy de borda chega nele pela rede `edge`
(`flora-lis-nginx:80`). TLS, redirecionamento HTTP→HTTPS e certificados são do
Caddy.

---

## 5. Variáveis de ambiente — referência completa

### API (`docker-compose.prod.yml` → serviço `api`)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `AUTH_SECRET` | ✅ | Segredo JWT compartilhado com o front (≥ 32 chars) |
| `SETTINGS_ENCRYPTION_KEY` | ✅ | Chave base64 de 32 bytes para credenciais (`openssl rand -base64 32`) |
| `SETTINGS_ENCRYPTION_PREVIOUS_KEYS` | — | Chaves antigas separadas por vírgula durante rotação |
| `CORS_ORIGIN` | ✅ | URL do frontend, ex: `https://floruna.com.br` |
| `MONGODB_URI` | — | Definido internamente: `mongodb://mongo:27017/flora-lis` |
| `GIFT_CARD_PRICE` | — | Preço padrão do cartão em centavos (default 590). Configurável pelo admin em `/admin/configuracoes` |
| `PIX_KEY` | — | Chave Pix (default: `contato@floraelis.com.br`) |
| `PIX_MERCHANT_NAME` | — | Nome no BR Code (default: `Flora e Lis`) |
| `PIX_MERCHANT_CITY` | — | Cidade no BR Code (default: `SAO PAULO`) |

### Web (`docker-compose.prod.yml` → serviço `web`)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `AUTH_SECRET` | ✅ | Mesmo valor da API |
| `API_URL` | — | Definido internamente: `http://api:4000/api` |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | — | Número para notificações (default: `5511999999999`) |
| `NEXT_PUBLIC_PIX_KEY` | — | Exibição da chave Pix no checkout (display only) |

---

## 6. Rollback

O deploy copia as tags vigentes para `.image-tags.previous` antes de trocar os
containers. Depois valida readiness, `nginx -t` e o SHA de API e web; se algum
deles falhar, restaura automaticamente as imagens e a configuração nginx
anteriores.

Para forçar manualmente o mesmo rollback:

```bash
cd /home/deploy/flora-lis
cp .image-tags.previous .image-tags

docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  pull && \
docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  up -d
```

Todas as imagens ficam tagueadas com o SHA do commit no ghcr.io, então qualquer versão é recuperável enquanto não for removida manualmente.
