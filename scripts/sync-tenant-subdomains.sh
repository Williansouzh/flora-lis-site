#!/usr/bin/env bash
#
# Mantém o certificado da PLATAFORMA cobrindo o subdomínio de cada loja.
#
# Por que existe: cada loja do SaaS vive em {slug}.PLATFORM_DOMAIN, e o nginx já
# responde por `*.DOMAIN` (server_name no app.https.conf.template). O que falta é
# o CERTIFICADO: emitido sem wildcard, ele só tem o domínio raiz, e toda loja
# nova abre com ERR_CERT_COMMON_NAME_INVALID. Pior, o header HSTS da plataforma
# usa `includeSubDomains` — o navegador nem oferece a opção de prosseguir.
#
# O certificado wildcard resolveria isso de uma vez, mas exige desafio DNS-01,
# ou seja, controlar os registros TXT do domínio. Com <ip>.sslip.io isso não
# existe. Este script é a saída para esse caso: como TODO subdomínio de sslip.io
# já resolve para o mesmo IP, o desafio HTTP-01 funciona, e o certificado é
# EXPANDIDO para incluir cada loja como SAN.
#
#   ⚠  Solução de contorno, não o destino. Ver "Limites" no fim do arquivo.
#      Com domínio próprio, use o wildcard:
#      WILDCARD=1 DNS_PLUGIN=route53 DOMAIN=seudominio.com.br bash nginx/init-letsencrypt.sh
#
# Rode via cron no host, junto do sync-custom-domains.sh:
#   */15 * * * * cd /opt/flora-lis && ./scripts/sync-tenant-subdomains.sh >> /var/log/flora-subdomains.log 2>&1
#
# Variáveis:
#   DOMAIN            domínio da plataforma (default: lido do .env)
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

# `|| true`: sob `set -euo pipefail`, um grep sem match encerraria o script em
# silêncio dentro da substituição de comando.
getenv() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"' || true; }

DOMAIN="${DOMAIN:-$(getenv PLATFORM_DOMAIN)}"
DOMAIN="${DOMAIN:-$(getenv DOMAIN)}"
: "${DOMAIN:?defina DOMAIN (ou PLATFORM_DOMAIN no .env)}"

log() { echo "[subdomains] $*"; }

# ── 1. Slugs de TODAS as lojas ───────────────────────────────────────────────
# Lidos direto do banco, pelo próprio container da API — ele já tem o mongoose
# e a MONGODB_URI que a aplicação usa. A rota `GET /tenants` daria a mesma
# lista, mas exige um JWT de superadmin, que vale 8h e nasce atrás de um OTP
# por e-mail: no cron, isso significa alguém renovando token à mão todo dia.
# Aqui não há credencial nova para guardar nem para expirar.
SLUGS=$(
  "${COMPOSE[@]}" exec -T api node -e '
    const mongoose = require("mongoose");
    (async () => {
      await mongoose.connect(process.env.MONGODB_URI);
      const rows = await mongoose.connection.db
        .collection("tenants")
        .find({}, { projection: { slug: 1 } })
        .toArray();
      // Loja suspensa continua na lista: ela precisa de TLS válido para
      // conseguir mostrar a própria página de suspensão.
      for (const row of rows) if (row.slug) console.log(row.slug);
      await mongoose.disconnect();
    })().catch((err) => { console.error(err.message); process.exit(1); });
  '
) || { log "falha ao ler os slugs pelo container da API"; exit 1; }

if [[ -z "${SLUGS//[[:space:]]/}" ]]; then
  log "ERRO: nenhuma loja encontrada — o container da API está no ar?"
  exit 1
fi

# ── 2. Nomes desejados: raiz + um por loja ───────────────────────────────────
WANTED=("$DOMAIN")
while read -r SLUG; do
  [[ -n "$SLUG" ]] || continue
  WANTED+=("$SLUG.$DOMAIN")
done <<< "$SLUGS"

# O Let's Encrypt recusa mais de 100 nomes por certificado. Falhar aqui, com a
# mensagem certa, é melhor do que descobrir pelo erro opaco do certbot.
if (( ${#WANTED[@]} > 100 )); then
  log "ERRO: ${#WANTED[@]} nomes — o limite do Let's Encrypt é 100 por certificado."
  log "      Este esquema chegou ao teto. Migre para um domínio próprio com"
  log "      certificado wildcard (WILDCARD=1 DNS_PLUGIN=route53)."
  exit 1
fi

# ── 3. O que o certificado atual já cobre ────────────────────────────────────
# Lido de DENTRO do container: em certbot, live/<dom>/ aponta para archive/, que
# é 0700 root — o usuário de deploy não consegue ler o arquivo no host.
#
# Duas armadilhas de leitura, ambas já vistas em produção:
#  • o rótulo da lista MUDOU de nome entre versões do certbot — era `Domains:`
#    e virou `Identifiers:` quando o ACME passou a aceitar IP além de domínio.
#    Aceitamos os dois: casar só um faz o script achar que o certificado não
#    existe e recusar-se a trabalhar;
#  • `2>&1` porque relatório e diagnóstico trocam de stream conforme a versão,
#    e `2>/dev/null` chegou a engolir justamente a resposta.
RAW=$(
  "${COMPOSE[@]}" run --rm --entrypoint certbot certbot \
    certificates --cert-name "$DOMAIN" 2>&1 || true
)
CURRENT=$(
  printf '%s\n' "$RAW" \
    | sed -n -e 's/^ *Domains: //p' -e 's/^ *Identifiers: //p' \
    | tr ' ' '\n' | tr -d '\r'
)

if [[ -z "$CURRENT" ]]; then
  log "ERRO: não consegui ler os domínios do certificado --cert-name $DOMAIN."
  log "      Se ele ainda não existe, emita o primeiro com:"
  log "      DOMAIN=$DOMAIN bash nginx/init-letsencrypt.sh"
  log "      Saída do certbot:"
  printf '%s\n' "$RAW" | sed 's/^/        /'
  exit 1
fi

MISSING=()
for NAME in "${WANTED[@]}"; do
  grep -qx "$NAME" <<< "$CURRENT" || MISSING+=("$NAME")
done

if (( ${#MISSING[@]} == 0 )); then
  log "certificado já cobre as ${#WANTED[@]} entradas — nada a fazer."
  exit 0
fi

log "faltando no certificado: ${MISSING[*]}"

# ── 4. Reemite o MESMO certificado com a lista completa ──────────────────────
# `--cert-name $DOMAIN` mantém o caminho que o nginx já aponta, então nenhuma
# configuração muda. Só reemitimos quando falta nome: loja REMOVIDA deixa o
# nome obsoleto no certificado até a próxima expansão, de propósito — reemitir
# por remoção gastaria cota do Let's Encrypt sem ninguém ganhar nada.
DOMAIN_ARGS=()
for NAME in "${WANTED[@]}"; do DOMAIN_ARGS+=(-d "$NAME"); done

STAGING_FLAG=()
[[ "${CERTBOT_STAGING:-$(getenv CERTBOT_STAGING)}" == "1" ]] && STAGING_FLAG=(--staging)

EMAIL="${CERTBOT_EMAIL:-$(getenv CERTBOT_EMAIL)}"
EMAIL_FLAG=(--register-unsafely-without-email)
[[ -n "$EMAIL" ]] && EMAIL_FLAG=(--email "$EMAIL")

log "expandindo o certificado para ${#WANTED[@]} nomes ..."
if ! "${COMPOSE[@]}" run --rm --entrypoint certbot certbot \
    certonly --webroot -w /var/www/certbot \
    --cert-name "$DOMAIN" --expand \
    "${DOMAIN_ARGS[@]}" \
    "${EMAIL_FLAG[@]}" "${STAGING_FLAG[@]}" \
    --agree-tos --no-eff-email --non-interactive; then
  log "ERRO: o certbot recusou a emissão. O site segue no ar com o certificado"
  log "      anterior; as lojas novas continuam sem TLS válido até resolver."
  exit 1
fi

# ── 5. Recarrega o nginx para servir o certificado novo ──────────────────────
log "recarregando nginx ..."
"${COMPOSE[@]}" exec -T nginx nginx -t
"${COMPOSE[@]}" exec -T nginx nginx -s reload
log "pronto: ${#WANTED[@]} nomes cobertos."

# ── Limites deste esquema ────────────────────────────────────────────────────
#  • 100 nomes por certificado → no máximo 99 lojas.
#  • O Let's Encrypt limita certificados por domínio registrado por semana, e
#    cada expansão conta como um certificado novo. Uma rajada de cadastros pode
#    esbarrar nisso — quando esbarra, a loja nova fica sem TLS até a janela
#    virar.
#  • A loja só passa a abrir depois que o cron rodar (até 15 min), não no
#    instante do cadastro.
# Nenhum desses limites existe com certificado wildcard, que é o caminho assim
# que houver um domínio próprio.
