#!/usr/bin/env bash
# ─── Emite o certificado TLS (Let's Encrypt via Certbot) para UM domínio ─────
# Funciona com domínio próprio OU com <IP>.sslip.io — HTTPS grátis sem comprar
# domínio (o sslip.io resolve <ip>.sslip.io para o próprio IP).
#
# Rode no servidor, dentro de /opt/flora-lis, com as portas 80/443 liberadas no
# Security Group do EC2:
#
#   # Sem domínio próprio (usa o IP público via sslip.io):
#   DOMAIN=$(curl -s http://checkip.amazonaws.com | tr '.' '-').sslip.io \
#     bash nginx/init-letsencrypt.sh
#
#   # Com domínio próprio (registro A já apontando para o EC2):
#   DOMAIN=floraelis.com.br bash nginx/init-letsencrypt.sh
#
# Se DOMAIN não for passado, é lido do .env. Opcionais no .env:
#   CERTBOT_EMAIL    email para avisos de expiração
#   CERTBOT_STAGING  1 = ambiente de teste (evita rate limit ao depurar)
set -euo pipefail

# `|| true` no fim: sem isto, quando a chave não existe no .env o grep retorna
# 1 e, com `set -euo pipefail`, o script morreria em silêncio no `email=`.
getenv() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"' || true; }

DOMAIN="${DOMAIN:-$(getenv DOMAIN)}"
email="${CERTBOT_EMAIL:-$(getenv CERTBOT_EMAIL)}"; email="${email:-williansouza4041@gmail.com}"
staging="${CERTBOT_STAGING:-$(getenv CERTBOT_STAGING)}"; staging="${staging:-0}"
rsa_key_size=4096
data_path="./certbot"

if [ -z "$DOMAIN" ]; then
  echo "ERRO: defina DOMAIN. Ex.:"
  echo "  DOMAIN=\$(curl -s http://checkip.amazonaws.com | tr '.' '-').sslip.io bash nginx/init-letsencrypt.sh"
  exit 1
fi

compose() { docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags "$@"; }

echo "### Domínio: $DOMAIN"

# 1. Garante nginx no ar em HTTP-only (serve o site + desafio ACME).
mkdir -p nginx "$data_path/conf" "$data_path/www"
cp nginx/app.http.conf nginx/app.conf
compose up -d nginx
compose exec nginx nginx -s reload 2>/dev/null || true

# 2. Parâmetros TLS recomendados (baixados uma vez).
if [ ! -e "$data_path/conf/options-ssl-nginx.conf" ] || [ ! -e "$data_path/conf/ssl-dhparams.pem" ]; then
  echo "### Baixando parâmetros TLS recomendados..."
  curl -fsSL https://raw.githubusercontent.com/certbot/certbot/master/certbot-nginx/certbot_nginx/_internal/tls_configs/options-ssl-nginx.conf \
    > "$data_path/conf/options-ssl-nginx.conf"
  curl -fsSL https://raw.githubusercontent.com/certbot/certbot/master/certbot/certbot/ssl-dhparams.pem \
    > "$data_path/conf/ssl-dhparams.pem"
fi

# 3. Solicita o certificado (desafio webroot).
echo "### Solicitando certificado para $DOMAIN..."
staging_arg=""; [ "$staging" != "0" ] && staging_arg="--staging"
email_arg="--email $email"; [ -z "$email" ] && email_arg="--register-unsafely-without-email"

compose run --rm --entrypoint "\
  certbot certonly --webroot -w /var/www/certbot \
    $staging_arg $email_arg -d $DOMAIN \
    --rsa-key-size $rsa_key_size --agree-tos --no-eff-email" certbot

# 4. Gera o app.conf HTTPS a partir do template e recarrega o nginx.
echo "### Ativando HTTPS..."
sed "s/__DOMAIN__/$DOMAIN/g" nginx/app.https.conf.template > nginx/app.conf
compose exec nginx nginx -t
compose exec nginx nginx -s reload

echo ""
echo "### ✅ HTTPS ativo em https://$DOMAIN"
echo "### Agora ajuste o .env e recrie web+api:"
echo "###   COOKIE_SECURE=true"
echo "###   CORS_ORIGIN=https://$DOMAIN"
echo "###   FRONTEND_URL=https://$DOMAIN"
echo "###   DOMAIN=$DOMAIN"
echo "###   docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags up -d web api"
