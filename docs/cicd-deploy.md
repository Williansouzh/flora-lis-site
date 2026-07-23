# CI/CD — GitHub Actions + AWS EC2

Pipeline completo: testes → build de imagens → push no ghcr.io → deploy no EC2 via SSH.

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
    scp docker-compose.prod.yml → EC2:/opt/flora-lis/
    ssh → docker compose pull + up -d + image prune
```

PRs só rodam CI (sem deploy). Merge na `main` dispara o pipeline completo.
O job `browser` usa MongoDB descartável, Chromium real e bloqueia a publicação
das duas imagens. Em falha, traces, vídeos, screenshots e relatório HTML ficam
disponíveis no artifact `playwright-diagnostics` por sete dias.

---

## 1. Secrets no GitHub

`Settings → Secrets and variables → Actions → New repository secret`

| Secret | Descrição |
|---|---|
| `EC2_HOST` | IP público ou hostname do EC2 |
| `EC2_USER` | Usuário SSH — `ubuntu` (Ubuntu AMI) ou `ec2-user` (Amazon Linux) |
| `EC2_SSH_KEY` | Conteúdo completo do arquivo `.pem` da key pair |

> O `GITHUB_TOKEN` (para push no ghcr.io) é gerado automaticamente pelo Actions — não precisa criar.

---

## 2. Setup do EC2 (uma vez)

### 2.1 Instalar Docker

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-plugin
sudo usermod -aG docker $USER
newgrp docker   # aplica sem precisar fazer logout
```

### 2.2 Criar diretório e `.env` de produção

```bash
sudo mkdir -p /opt/flora-lis
sudo chown $USER:$USER /opt/flora-lis
cd /opt/flora-lis

cat > .env <<'EOF'
AUTH_SECRET=<string-aleatória-segura-mínimo-32-caracteres>
CORS_ORIGIN=https://floraelis.com.br
NEXT_PUBLIC_WHATSAPP_NUMBER=5511999999999
NEXT_PUBLIC_PIX_KEY=contato@floraelis.com.br
SEED_ADMIN_EMAIL=admin@floraelis.com.br
SEED_ADMIN_PASSWORD=<senha-segura>
EOF

chmod 600 .env
```

> Gere o `AUTH_SECRET` com: `openssl rand -hex 32`

### 2.3 Autenticar no ghcr.io

Crie um **Personal Access Token** no GitHub com o escopo `read:packages`:
`Settings → Developer settings → Personal access tokens → Fine-grained`

```bash
echo "<GITHUB_TOKEN>" | docker login ghcr.io -u <GITHUB_USERNAME> --password-stdin
```

---

## 3. Primeiro deploy

Após o CI rodar pela primeira vez e as imagens estarem publicadas no ghcr.io:

```bash
cd /opt/flora-lis

# As tags de imagem são escritas pelo CI — copie manualmente na primeira vez:
cat > .image-tags <<'EOF'
API_IMAGE=ghcr.io/<owner>/<repo>/api:latest
WEB_IMAGE=ghcr.io/<owner>/<repo>/web:latest
EOF

# Sobe a stack
docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags up -d

# Semeia o banco (apenas uma vez)
docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  --profile seed run --rm seed
```

> Após o primeiro seed, o admin é criado com os valores de `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`.

---

## 4. Nginx (proxy reverso recomendado)

As portas 3000 e 4000 ficam vinculadas apenas ao `127.0.0.1` no `docker-compose.prod.yml`.
Use Nginx como proxy reverso para expor HTTPS:

```nginx
# /etc/nginx/sites-available/floraelis
server {
    listen 80;
    server_name floraelis.com.br www.floraelis.com.br;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name floraelis.com.br www.floraelis.com.br;

    ssl_certificate     /etc/letsencrypt/live/floraelis.com.br/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/floraelis.com.br/privkey.pem;

    # Frontend Next.js
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # API NestJS (se precisar expor externamente)
    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Instale o certificado com Certbot:

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo certbot --nginx -d floraelis.com.br -d www.floraelis.com.br
```

---

## 5. Variáveis de ambiente — referência completa

### API (`docker-compose.prod.yml` → serviço `api`)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `AUTH_SECRET` | ✅ | Segredo JWT compartilhado com o front (≥ 32 chars) |
| `SETTINGS_ENCRYPTION_KEY` | ✅ | Chave base64 de 32 bytes para credenciais (`openssl rand -base64 32`) |
| `SETTINGS_ENCRYPTION_PREVIOUS_KEYS` | — | Chaves antigas separadas por vírgula durante rotação |
| `CORS_ORIGIN` | ✅ | URL do frontend, ex: `https://floraelis.com.br` |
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
cd /opt/flora-lis
cp .image-tags.previous .image-tags

docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  pull && \
docker compose -f docker-compose.prod.yml \
  --env-file .env --env-file .image-tags \
  up -d
```

Todas as imagens ficam tagueadas com o SHA do commit no ghcr.io, então qualquer versão é recuperável enquanto não for removida manualmente.
