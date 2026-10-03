#!/usr/bin/env bash
#
# Emite certificado TLS e publica a configuração do nginx para cada domínio
# próprio VERIFICADO das lojas.
#
# Por que existe: o certificado wildcard cobre apenas `*.PLATFORM_DOMAIN`. Um
# domínio próprio (minhaflora.com.br) servido por ele resulta em erro de
# certificado — a loja abre com a tela vermelha do navegador. Este script fecha
# essa lacuna emitindo um certificado por domínio via Let's Encrypt (HTTP-01,
# que só funciona porque o domínio já aponta para cá).
#
# Rode via cron no host (a cada 6h dá conta de domínios novos e renovação):
#   0 */6 * * * cd /opt/flora-lis && ./scripts/sync-custom-domains.sh >> /var/log/flora-domains.log 2>&1
#
# Variáveis:
#   CERTBOT_EMAIL     e-mail de avisos do Let's Encrypt
#   CERTBOT_STAGING   1 para usar o ambiente de teste do Let's Encrypt
#
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
COMPOSE=(docker compose -f "$COMPOSE_FILE")
# O compose de produção declara `${API_IMAGE:?}` / `${WEB_IMAGE:?}`, e o
# docker resolve TODAS as variáveis do arquivo antes de executar qualquer
# serviço — mesmo um `run` no certbot, que não usa nenhuma delas. O deploy
# grava as tags em `.image-tags` e sempre invoca o compose com os dois
# env-files; sem repetir isso aqui, o script morre com "required variable
# API_IMAGE is missing a value" sem chegar a fazer nada.
if [[ -f .env ]]; then COMPOSE+=(--env-file .env); fi
if [[ -f .image-tags ]]; then COMPOSE+=(--env-file .image-tags); fi
CONF_DIR="./nginx/custom-domains"
CERT_ROOT="./certbot/conf/live"

mkdir -p "$CONF_DIR"

log() { echo "[domains] $*"; }

# ── 1. Lista TODOS os domínios verificados ───────────────────────────────────
# Lidos direto do banco, pelo próprio container da API — ele já tem o mongoose
# e a MONGODB_URI que a aplicação usa. A rota `GET /tenants/custom-domains`
# daria a mesma lista, mas exige um JWT de superadmin, que vale 8h e nasce
# atrás de um OTP por e-mail: no cron, isso significa alguém renovando token à
# mão todo dia. Mesmo critério da rota (listVerifiedCustomDomainsPaginated).
RAW_DOMAINS=$(
  "${COMPOSE[@]}" exec -T api node -e '
    const mongoose = require("mongoose");
    (async () => {
      await mongoose.connect(process.env.MONGODB_URI);
      const rows = await mongoose.connection.db
        .collection("tenants")
        .find(
          { customDomainStatus: "verified", customDomain: { $ne: null }, status: "active" },
          { projection: { customDomain: 1 } },
        )
        .toArray();
      for (const row of rows) if (row.customDomain) console.log(row.customDomain);
      await mongoose.disconnect();
    })().catch((err) => { console.error(err.message); process.exit(1); });
  '
) || { log "falha ao ler os domínios pelo container da API"; exit 1; }

# O valor vira nome de arquivo e `server_name` do nginx. A API valida o domínio
# no cadastro, mas aqui ele vem direto do banco — um valor fora do formato
# nunca chega a um caminho de arquivo nem à configuração.
DOMAINS=""
while read -r DOMAIN; do
  [[ -n "$DOMAIN" ]] || continue
  if [[ ! "$DOMAIN" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]]; then
    log "AVISO: ignorando domínio fora do formato: $DOMAIN"
    continue
  fi
  DOMAINS+="${DOMAINS:+$'\n'}$DOMAIN"
done <<< "$RAW_DOMAINS"

if [[ -z "$DOMAINS" ]]; then
  log "nenhum domínio próprio verificado — nada a fazer."
  exit 0
fi

CHANGED=0

while read -r DOMAIN; do
  [[ -n "$DOMAIN" ]] || continue

  # ── 2. Certificado (idempotente: o certbot pula o que já é válido) ─────────
  if [[ ! -d "$CERT_ROOT/$DOMAIN" ]]; then
    log "emitindo certificado para $DOMAIN ..."
    STAGING_FLAG=()
    [[ "${CERTBOT_STAGING:-0}" == "1" ]] && STAGING_FLAG=(--staging)

    if "${COMPOSE[@]}" run --rm --entrypoint certbot certbot \
        certonly --webroot -w /var/www/certbot \
        -d "$DOMAIN" \
        --email "${CERTBOT_EMAIL:-admin@$DOMAIN}" \
        --agree-tos --no-eff-email --non-interactive \
        "${STAGING_FLAG[@]}"; then
      log "certificado emitido para $DOMAIN"
    else
      # Domínio que ainda não propagou não pode travar os demais.
      log "AVISO: emissão falhou para $DOMAIN (DNS ainda apontando?) — seguindo."
      continue
    fi
  fi

  # ── 3. server block do nginx ──────────────────────────────────────────────
  CONF="$CONF_DIR/$DOMAIN.conf"
  CANDIDATE=$(mktemp "$CONF_DIR/.${DOMAIN}.XXXXXX")
  cat > "$CANDIDATE" <<NGINX
# Gerado por scripts/sync-custom-domains.sh — não edite à mão.
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;

    include /etc/nginx/security-headers.conf;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://\$host\$request_uri; }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name $DOMAIN;

    ssl_certificate     /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    include /etc/nginx/security-headers.conf;
    add_header Strict-Transport-Security "max-age=31536000" always;

    client_max_body_size 8M;

    location / {
        proxy_pass http://flora_web;
        proxy_http_version 1.1;
        proxy_set_header Upgrade           \$http_upgrade;
        proxy_set_header Connection        \$connection_upgrade;
        # \$host preserva o domínio da loja: é ele que o TenantResolver usa
        # para descobrir de qual floricultura é a request.
        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        # Sobrescreve o que o cliente mandar: sem isto, um visitante poderia
        # forjar X-Forwarded-Host e ser roteado para outra loja.
        proxy_set_header X-Forwarded-Host  \$host;
        proxy_read_timeout 60s;
    }
}
NGINX
  if [[ ! -f "$CONF" ]] || ! cmp -s "$CANDIDATE" "$CONF"; then
    log "atualizando $CONF"
    mv "$CANDIDATE" "$CONF"
    CHANGED=1
  else
    rm -f "$CANDIDATE"
  fi
done <<< "$DOMAINS"

# ── 4. Remove configs de domínios que deixaram de valer ──────────────────────
for CONF in "$CONF_DIR"/*.conf; do
  [[ -e "$CONF" ]] || continue
  NAME=$(basename "$CONF" .conf)
  if ! grep -qx "$NAME" <<< "$DOMAINS"; then
    log "removendo config órfã de $NAME"
    rm -f "$CONF"
    CHANGED=1
  fi
done

# ── 5. Recarrega o nginx só se algo mudou ────────────────────────────────────
if [[ "$CHANGED" -eq 1 ]]; then
  log "recarregando nginx ..."
  "${COMPOSE[@]}" exec -T nginx nginx -t && \
  "${COMPOSE[@]}" exec -T nginx nginx -s reload
  log "nginx recarregado."
else
  log "nenhuma mudança."
fi
