#!/usr/bin/env bash
# ─── Emissão inicial do certificado TLS (Let's Encrypt via Certbot) ──────────
# Rode UMA vez no servidor, dentro de /opt/flora-lis, DEPOIS que o DNS de
# floraelis.com.br e www.floraelis.com.br já apontarem para o IP do EC2
# (registros A) e as portas 80/443 estiverem liberadas no Security Group.
#
#   bash nginx/init-letsencrypt.sh
#
# Variáveis opcionais (exporte antes de rodar, ou coloque no .env):
#   CERTBOT_EMAIL    email para avisos de expiração (default abaixo)
#   CERTBOT_STAGING  1 = ambiente de teste do Let's Encrypt (evita rate limit)
set -euo pipefail

domains=(floraelis.com.br www.floraelis.com.br)
email="${CERTBOT_EMAIL:-williansouza4041@gmail.com}"
staging="${CERTBOT_STAGING:-0}"
rsa_key_size=4096
data_path="./certbot"

compose() {
  docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags "$@"
}

# 1. Parâmetros TLS recomendados pelo Certbot (baixados uma vez).
if [ ! -e "$data_path/conf/options-ssl-nginx.conf" ] || [ ! -e "$data_path/conf/ssl-dhparams.pem" ]; then
  echo "### Baixando parâmetros TLS recomendados..."
  mkdir -p "$data_path/conf"
  curl -fsSL https://raw.githubusercontent.com/certbot/certbot/master/certbot-nginx/certbot_nginx/_internal/tls_configs/options-ssl-nginx.conf \
    > "$data_path/conf/options-ssl-nginx.conf"
  curl -fsSL https://raw.githubusercontent.com/certbot/certbot/master/certbot/certbot/ssl-dhparams.pem \
    > "$data_path/conf/ssl-dhparams.pem"
fi

# 2. Certificado "dummy" só para o nginx conseguir subir na primeira vez.
live_path="/etc/letsencrypt/live/${domains[0]}"
echo "### Criando certificado temporário para ${domains[0]}..."
mkdir -p "$data_path/conf/live/${domains[0]}"
compose run --rm --entrypoint "\
  openssl req -x509 -nodes -newkey rsa:$rsa_key_size -days 1 \
    -keyout '$live_path/privkey.pem' \
    -out '$live_path/fullchain.pem' \
    -subj '/CN=localhost'" certbot

# 3. Sobe o nginx com o cert temporário.
echo "### Subindo nginx..."
compose up -d nginx

# 4. Descarta o cert temporário.
echo "### Removendo certificado temporário..."
compose run --rm --entrypoint "\
  rm -Rf /etc/letsencrypt/live/${domains[0]} && \
  rm -Rf /etc/letsencrypt/archive/${domains[0]} && \
  rm -Rf /etc/letsencrypt/renewal/${domains[0]}.conf" certbot

# 5. Solicita o certificado real via desafio webroot.
echo "### Solicitando certificado Let's Encrypt para: ${domains[*]}"
domain_args=""
for d in "${domains[@]}"; do domain_args="$domain_args -d $d"; done

email_arg="--email $email"
[ -z "$email" ] && email_arg="--register-unsafely-without-email"
staging_arg=""
[ "$staging" != "0" ] && staging_arg="--staging"

compose run --rm --entrypoint "\
  certbot certonly --webroot -w /var/www/certbot \
    $staging_arg $email_arg $domain_args \
    --rsa-key-size $rsa_key_size \
    --agree-tos --no-eff-email --force-renewal" certbot

# 6. Recarrega o nginx com o certificado real.
echo "### Recarregando nginx..."
compose exec nginx nginx -s reload

echo ""
echo "### ✅ Pronto! HTTPS ativo em https://${domains[0]}"
echo "### Agora defina COOKIE_SECURE=true no .env e recrie o web:"
echo "###   docker compose -f docker-compose.prod.yml --env-file .env --env-file .image-tags up -d web"
