#!/usr/bin/env bash
#
# Restauração do MongoDB a partir de um dump do serviço `backup`.
#
# LEIA E TESTE ANTES DE PRECISAR. Um backup nunca restaurado não é um backup —
# é um arquivo. Pelo menos uma vez por trimestre, restaure de verdade num
# cluster de ensaio (RESTORE_URI) — o --dry-run só prova que o arquivo abre.
#
# Uso:
#   scripts/restore-mongo.sh --list
#   scripts/restore-mongo.sh --dry-run flora-lis_20260721_030000.archive.gz
#   RESTORE_URI='mongodb+srv://...ensaio...' scripts/restore-mongo.sh flora-lis_20260721_030000.archive.gz
#   scripts/restore-mongo.sh flora-lis_20260721_030000.archive.gz
#
# Variáveis:
#   COMPOSE_FILE      default: docker-compose.prod.yml
#   RESTORE_URI       destino da restauração. Default: o MONGODB_URI do .env,
#                     ou seja, a PRODUÇÃO. Defina para ensaiar noutro cluster.
#   BACKUP_S3_BUCKET  se definido, --list também olha no S3, e um dump que não
#                     está no volume local é baixado de lá (instância nova)
#
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
COMPOSE=(docker compose -f "$COMPOSE_FILE")
# O compose de produção declara `${API_IMAGE:?}` / `${WEB_IMAGE:?}`, e o
# docker resolve TODAS as variáveis do arquivo antes de executar qualquer
# serviço — mesmo um `run` que não usa nenhuma delas. O deploy
# grava as tags em `.image-tags` e sempre invoca o compose com os dois
# env-files; sem repetir isso aqui, o script morre com "required variable
# API_IMAGE is missing a value" sem chegar a fazer nada.
if [[ -f .env ]]; then COMPOSE+=(--env-file .env); fi
if [[ -f .image-tags ]]; then COMPOSE+=(--env-file .image-tags); fi
# O serviço `backup` está no profile `backup`; sem o profile o `run` não o acha.
COMPOSE+=(--profile backup)
DRY_RUN=0

# `|| true`: sob `set -euo pipefail`, um grep sem match encerraria o script em
# silêncio dentro da substituição de comando.
getenv() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"' || true; }

BACKUP_S3_BUCKET="${BACKUP_S3_BUCKET:-$(getenv BACKUP_S3_BUCKET)}"
# Restaurar em outro cluster é ensaio; restaurar no MONGODB_URI é produção.
PRODUCTION=1
if [[ -n "${RESTORE_URI:-}" && "$RESTORE_URI" != "$(getenv MONGODB_URI)" ]]; then
  PRODUCTION=0
fi

die() { echo "erro: $*" >&2; exit 1; }

usage() {
  sed -n '2,21p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

# Roda um comando no container de backup, com o volume dos dumps em /backups.
# A URI de destino entra por variável de ambiente, nunca como argumento: assim
# a senha do Atlas não aparece no `ps` do host nem no histórico do shell.
# Dentro do container, "$TARGET" é o RESTORE_URI ou, sem ele, o MONGO_URI.
# `</dev/null`: o `run` herda o stdin e consumiria a resposta da confirmação.
in_backup() {
  "${COMPOSE[@]}" run --rm --no-deps -T -e RESTORE_URI --entrypoint sh backup \
    -c 'TARGET="${RESTORE_URI:-$MONGO_URI}"; '"$1" </dev/null
}

# ── Argumentos ───────────────────────────────────────────────────────────────
ARCHIVE=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --list)    ACTION=list; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage 0 ;;
    -*)        die "opção desconhecida: $1" ;;
    *)         ARCHIVE="$1"; shift ;;
  esac
done

# ── Listagem ─────────────────────────────────────────────────────────────────
if [[ "${ACTION:-}" == "list" ]]; then
  echo "Dumps no volume local (mais recentes primeiro):"
  in_backup 'ls -lht /backups/*.archive.gz 2>/dev/null || echo "  (nenhum)"'
  if [[ -n "$BACKUP_S3_BUCKET" ]]; then
    echo
    echo "Dumps no S3 (s3://$BACKUP_S3_BUCKET/mongo/):"
    aws s3 ls "s3://$BACKUP_S3_BUCKET/mongo/" | sort -r | head -20
  fi
  exit 0
fi

[[ -n "$ARCHIVE" ]] || usage 1
# O nome vai parar dentro de `sh -c`: só aceite o formato que o backup grava.
[[ "$ARCHIVE" =~ ^[A-Za-z0-9._-]+\.archive\.gz$ ]] \
  || die "nome de arquivo inesperado: $ARCHIVE (esperado *.archive.gz, sem caminho)"

# ── Busca no S3 se o dump não está no volume ─────────────────────────────────
# Cenário que justifica o backup existir: a instância morreu e esta é uma nova,
# com o volume vazio. O dump só existe no S3.
if ! in_backup "test -f '/backups/$ARCHIVE'"; then
  [[ -n "$BACKUP_S3_BUCKET" ]] \
    || die "$ARCHIVE não está no volume local e BACKUP_S3_BUCKET não está definido."
  echo "[restore] $ARCHIVE não está no volume — baixando de s3://$BACKUP_S3_BUCKET/mongo/ ..."
  INCOMING=$(mktemp -d)
  trap 'rm -rf "$INCOMING"' EXIT
  aws s3 cp "s3://$BACKUP_S3_BUCKET/mongo/$ARCHIVE" "$INCOMING/$ARCHIVE"
  "${COMPOSE[@]}" run --rm --no-deps -T -v "$INCOMING:/incoming:ro" \
    --entrypoint cp backup "/incoming/$ARCHIVE" "/backups/$ARCHIVE" </dev/null
fi

# ── Dry run ──────────────────────────────────────────────────────────────────
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[restore] DRY RUN — validando que o arquivo abre e lendo o índice."
  in_backup "gzip -t '/backups/$ARCHIVE' && echo '[restore] gzip íntegro'
             mongorestore --uri=\"\$TARGET\" --gzip --archive='/backups/$ARCHIVE' \
               --dryRun -v 2>&1 | tail -20"
  echo "[restore] Dry run concluído — nada foi alterado."
  echo "[restore] Isto NÃO prova que o restore funciona. Para isso, ensaie com RESTORE_URI."
  exit 0
fi

# ── Confirmação ──────────────────────────────────────────────────────────────
# `--drop` apaga cada coleção antes de reinserir. Num SaaS multi-tenant isso
# atinge TODAS as lojas de uma vez — daí a confirmação explícita.
if [[ "$PRODUCTION" -eq 1 ]]; then
  cat <<AVISO

  ┌───────────────────────────────────────────────────────────────────┐
  │  ATENÇÃO: restauração DESTRUTIVA na PRODUÇÃO                      │
  │                                                                   │
  │  Isto vai APAGAR e recriar as coleções do banco com o conteúdo    │
  │  de $ARCHIVE
  │  Todos os dados gravados DEPOIS desse dump serão perdidos, em     │
  │  TODAS as lojas do SaaS.                                          │
  │                                                                   │
  │  Só quer testar o backup? Cancele e use RESTORE_URI (ensaio).     │
  └───────────────────────────────────────────────────────────────────┘

AVISO
  read -r -p 'Digite "restaurar" para continuar: ' confirm
  [[ "$confirm" == "restaurar" ]] || die "cancelado."
else
  echo "[restore] ENSAIO: destino é RESTORE_URI, a produção não é tocada."
  read -r -p 'O destino terá as coleções apagadas e recriadas. Digite "ensaiar": ' confirm
  [[ "$confirm" == "ensaiar" ]] || die "cancelado."
fi

# ── Restauração ──────────────────────────────────────────────────────────────
if [[ "$PRODUCTION" -eq 1 ]]; then
  # Fica no volume, ao lado dos dumps — não em /tmp do host, que some num
  # reboot. O prefixo `pre-restore_` o mantém fora da retenção e do sync do S3.
  PRE="pre-restore_$(date +%Y%m%d_%H%M%S).archive.gz"
  echo "[restore] Dump de segurança do estado ATUAL antes de sobrescrever..."
  in_backup "mongodump --uri=\"\$TARGET\" --gzip --archive='/backups/$PRE'"
  echo "[restore] Estado anterior salvo no volume como $PRE"

  # A API é parada durante a restauração: escritas concorrentes durante um
  # --drop deixariam o banco num estado misto entre o dump e o tráfego novo.
  echo "[restore] Parando api e web..."
  "${COMPOSE[@]}" stop api web
fi

echo "[restore] Restaurando $ARCHIVE ..."
in_backup "mongorestore --uri=\"\$TARGET\" --drop --gzip --archive='/backups/$ARCHIVE'"

if [[ "$PRODUCTION" -eq 1 ]]; then
  echo "[restore] Subindo api e web..."
  "${COMPOSE[@]}" up -d api web
  echo "[restore] Concluído. Verifique /api/v1/health/ready e uma loja real antes de liberar."
else
  echo "[restore] Ensaio concluído. Confira no cluster de ensaio a contagem de"
  echo "          tenants, orders e products contra a produção, e registre a data."
fi
