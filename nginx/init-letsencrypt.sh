#!/usr/bin/env bash
# ─── Emite o certificado TLS (Let's Encrypt via Certbot) ─────────────────────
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
#   # SaaS multi-tenant em <ip>.sslip.io: NÃO existe wildcard aqui — o desafio
#   #   DNS-01 exige controlar os TXT do domínio, e o sslip.io não permite.
#   #   Emita normal (sem WILDCARD) e mantenha os subdomínios das lojas com
#   #   scripts/sync-tenant-subdomains.sh no cron.
#   #
#   # SaaS multi-tenant com domínio PRÓPRIO (cobre a raiz E *.dominio — as lojas):
#   #  1. Crie os registros DNS: A @ -> IP  e  A * -> IP (wildcard).
#   #  2. Wildcard exige desafio DNS-01:
#   #     - Route 53:  WILDCARD=1 DNS_PLUGIN=route53 DOMAIN=... bash nginx/init-letsencrypt.sh
#   #       (a instância precisa de permissão route53:ChangeResourceRecordSets,
#   #        via instance profile ou AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY no ambiente)
#   #     - Outro DNS:  WILDCARD=1 DOMAIN=... bash nginx/init-letsencrypt.sh
#   #       (modo manual: o certbot mostra um registro TXT para você criar no
#   #        painel do seu DNS; a renovação também é manual a cada ~60 dias)
#
# Se DOMAIN não for passado, é lido do .env. Opcionais no .env:
#   CERTBOT_EMAIL    email para avisos de expiração
#   CERTBOT_STAGING  1 = ambiente de teste (evita rate limit ao depurar)
#   WILDCARD         1 = emite também para *.DOMAIN (exige DNS-01)
#   DNS_PLUGIN       route53 = DNS-01 automático via Route 53
set -euo pipefail

# `|| true` no fim: sem isto, quando a chave não existe no .env o grep retorna
# 1 e, com `set -euo pipefail`, o script morreria em silêncio no `email=`.
getenv() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"' || true; }

DOMAIN="${DOMAIN:-$(getenv DOMAIN)}"
email="${CERTBOT_EMAIL:-$(getenv CERTBOT_EMAIL)}"; email="${email:-williansouza4041@gmail.com}"
staging="${CERTBOT_STAGING:-$(getenv CERTBOT_STAGING)}"; staging="${staging:-0}"
wildcard="${WILDCARD:-$(getenv WILDCARD)}"; wildcard="${wildcard:-0}"
dns_plugin="${DNS_PLUGIN:-$(getenv DNS_PLUGIN)}"
rsa_key_size=4096
data_path="./certbot"

if [ -z "$DOMAIN" ]; then
  echo "ERRO: defina DOMAIN. Ex.:"
  echo "  DOMAIN=\$(curl -s http://checkip.amazonaws.com | tr '.' '-').sslip.io bash nginx/init-letsencrypt.sh"
  exit 1
fi

compose() { docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags "$@"; }

echo "### Domínio: $DOMAIN"

# 1. No HTTP-01, garante nginx em HTTP para servir o desafio. Wildcard usa
# DNS-01 e não precisa derrubar o HTTPS vigente enquanto aguarda o TXT/cert.
mkdir -p nginx "$data_path/conf" "$data_path/www"
if [ "$wildcard" = "0" ]; then
  cp nginx/app.http.conf nginx/app.conf
  # O nginx pode ser preparado usando os containers atuais. Subir dependências
  # aqui faria o Compose tentar baixar novamente as imagens privadas de API/web,
  # embora a emissão do certificado não dependa delas.
  compose up -d --no-deps nginx
  compose exec nginx nginx -s reload 2>/dev/null || true
else
  echo "### DNS-01: mantendo o nginx atual até o certificado ser emitido."
fi

# 2. Parâmetros TLS recomendados (baixados uma vez).
if [ ! -e "$data_path/conf/options-ssl-nginx.conf" ] || [ ! -e "$data_path/conf/ssl-dhparams.pem" ]; then
  echo "### Baixando parâmetros TLS recomendados..."
  curl -fsSL https://raw.githubusercontent.com/certbot/certbot/master/certbot-nginx/certbot_nginx/_internal/tls_configs/options-ssl-nginx.conf \
    > "$data_path/conf/options-ssl-nginx.conf"
  curl -fsSL https://raw.githubusercontent.com/certbot/certbot/master/certbot/certbot/ssl-dhparams.pem \
    > "$data_path/conf/ssl-dhparams.pem"
fi

# 3. Solicita o certificado.
staging_arg=""; [ "$staging" != "0" ] && staging_arg="--staging"
email_arg="--email $email"; [ -z "$email" ] && email_arg="--register-unsafely-without-email"

if [ "$wildcard" != "0" ]; then
  # Wildcard (*.DOMAIN) só existe via desafio DNS-01 — o Let's Encrypt exige
  # provar controle do DNS, não só do servidor web.
  echo "### Solicitando certificado wildcard para $DOMAIN e *.$DOMAIN..."
  if [ "$dns_plugin" = "route53" ]; then
    # Automático via Route 53. Credenciais: instance profile do EC2 ou
    # AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY exportados neste shell.
    docker run --rm \
      -v "$PWD/$data_path/conf:/etc/letsencrypt" \
      ${AWS_ACCESS_KEY_ID:+-e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY} \
      certbot/dns-route53 certonly --dns-route53 \
        $staging_arg $email_arg \
        -d "$DOMAIN" -d "*.$DOMAIN" \
        --cert-name "$DOMAIN" \
        --rsa-key-size $rsa_key_size --agree-tos --no-eff-email
  else
    # Manual: crie o(s) registro(s) TXT _acme-challenge quando o certbot pedir.
    # Renovação manual: rode este script de novo ante(s) do vencimento (90 dias).
    compose run --rm -it --entrypoint "\
      certbot certonly --manual --preferred-challenges dns \
        $staging_arg $email_arg \
        -d $DOMAIN -d *.$DOMAIN \
        --cert-name $DOMAIN \
        --rsa-key-size $rsa_key_size --agree-tos --no-eff-email" certbot
  fi
else
  echo "### Solicitando certificado para $DOMAIN (sem wildcard)..."
  echo "### AVISO: subdomínios de lojas (*.$DOMAIN) NÃO serão cobertos."
  echo "###        Cada loja nova vai abrir com ERR_CERT_COMMON_NAME_INVALID, e"
  echo "###        como o HSTS da plataforma usa includeSubDomains, o navegador"
  echo "###        nem oferece a opção de prosseguir."
  echo "###        • Com domínio próprio: WILDCARD=1 (ver cabeçalho)."
  echo "###        • Com <ip>.sslip.io, onde não há DNS-01 possível: rode"
  echo "###          scripts/sync-tenant-subdomains.sh no cron — ele expande"
  echo "###          ESTE certificado com o subdomínio de cada loja."
  compose run --rm --entrypoint "\
    certbot certonly --webroot -w /var/www/certbot \
      $staging_arg $email_arg -d $DOMAIN \
      --rsa-key-size $rsa_key_size --agree-tos --no-eff-email" certbot
fi

# 4. Gera o app.conf HTTPS a partir do template e recarrega o nginx.
echo "### Ativando HTTPS..."
sed "s/__DOMAIN__/$DOMAIN/g" nginx/app.https.conf.template > nginx/app.conf
compose exec nginx nginx -t
compose exec nginx nginx -s reload

echo ""
echo "### ✅ HTTPS ativo em https://$DOMAIN"
if [ "$wildcard" != "0" ]; then
  echo "### ✅ Subdomínios das lojas cobertos: https://*.$DOMAIN"
  if [ "$dns_plugin" = "route53" ]; then
    echo "### Renovação: troque a imagem do serviço certbot no docker-compose.prod.yml"
    echo "###   de certbot/certbot para certbot/dns-route53 (o 'certbot renew' do"
    echo "###   container precisa do plugin para renovar o wildcard)."
  else
    echo "### ATENÇÃO: certificado emitido em modo MANUAL — a renovação automática"
    echo "###   NÃO funciona. Rode este script novamente antes de 90 dias, ou migre"
    echo "###   o DNS para o Route 53 e use DNS_PLUGIN=route53."
  fi
fi
echo "### Agora ajuste o .env e recrie web+api:"
echo "###   COOKIE_SECURE=true"
echo "###   CORS_ORIGIN=https://$DOMAIN"
echo "###   FRONTEND_URL=https://$DOMAIN"
echo "###   PLATFORM_DOMAIN=$DOMAIN"
echo "###   DOMAIN=$DOMAIN"
echo "###   docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags up -d web api"
